import { DatePipe, DecimalPipe, formatDate } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ResolveFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CondimentApi, OrderApi, PartyApi } from '../api/api';
import {
  Condiment,
  CondimentStatistic,
  hasId,
  Order,
  Party,
  PartyCondiment,
  PartySave,
  Rating,
} from '../api/models';
import { AuthService, backendMessage } from '../auth/auth';
import { CondimentCatalog, groupByCategory } from '../shared/condiments';
import { NotificationService } from '../shared/notifications';
import { DOUGH_STEPS, doughFor, MORE_SPICES } from './dough';
import { EventTabs } from './event-tabs';
import { paprikaRecipe } from './paprika';
import { PartyCalculation } from './statistic';

/** Estimated number of pizzas of a new party */
const NEW_PARTY_PIZZAS = 8;

/** Editable state of one condiment row, kept apart from the shared condiment list. */
interface CondimentRow extends Condiment {
  active: boolean;
  amount: string;
  /** Ratings are no longer given, saved ones of past parties are kept */
  rating: Rating | null;
}

@Component({
  imports: [FormsModule, DatePipe, DecimalPipe, EventTabs],
  templateUrl: './party-edit.html',
})
export class PartyEdit {
  readonly party = input<Party>();
  /** Not resolved for a new party, the router then sets it to undefined */
  readonly orders = input<Order[] | undefined>();
  readonly condiments = input.required<Condiment[]>();
  readonly statistics = input.required<CondimentStatistic[]>();

  private readonly partyApi = inject(PartyApi);
  private readonly condimentApi = inject(CondimentApi);
  private readonly catalog = inject(CondimentCatalog);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);

  protected readonly calculation = computed(
    () => new PartyCalculation(this.statistics(), this.orders() ?? []),
  );

  /** Form model, initialized from the loaded party */
  protected model = {
    name: '',
    date: '',
    estimatedNumberOfPizzas: 0,
    blendStatistics: 50,
  };
  protected categories: [string, CondimentRow[]][] = [];

  /** Leaves out inactive condiments, and the heading of a category without active ones */
  protected readonly hideInactive = signal(false);

  /** The amount per pizza applies to all parties, so only admins change it */
  protected readonly canEditAmountPerPizza = inject(AuthService).hasRole('ADMIN');

  constructor() {
    // The router reuses this page when going from one party straight to another
    effect(() => {
      const party = this.party();
      const condiments = this.condiments();
      untracked(() => this.initialize(party, condiments));
    });
  }

  private initialize(party: Party | undefined, condiments: Condiment[]): void {
    this.model = party
      ? {
          name: party.name,
          date: party.date,
          estimatedNumberOfPizzas: party.estimatedNumberOfPizzas,
          blendStatistics: party.blendStatistics,
        }
      : { name: '', date: '', estimatedNumberOfPizzas: NEW_PARTY_PIZZAS, blendStatistics: 50 };
    const calculation = new Map(
      (party?.condimentCalculation ?? [])
        .filter((condiment) => condiment.condimentId !== null)
        .map((condiment) => [condiment.condimentId.value, condiment]),
    );
    const rows: CondimentRow[] = condiments.map((condiment) => {
      const saved = calculation.get(condiment.id.value);
      return {
        ...condiment,
        // A new party offers every condiment, the kitchen unticks what it doesn't buy
        active: party === undefined || hasId(party.condiments, condiment.id),
        amount: saved?.amount == null ? '' : String(saved.amount),
        rating: saved?.rating ?? null,
      };
    });
    this.categories = groupByCategory(rows);
  }

  /** Saved right away, it does not belong to this party. An empty field falls back to the statistic. */
  protected async saveAmountPerPizza(row: CondimentRow, value: string): Promise<void> {
    const amountPerPizza = parseAmount(value);
    try {
      await firstValueFrom(this.condimentApi.setAmountPerPizza(row.id, amountPerPizza));
      row.amountPerPizza = amountPerPizza;
      this.catalog.setAmountPerPizza(row.id, amountPerPizza);
      // The rows are plain objects, without signals the calculation is not refreshed by itself
      this.changeDetector.markForCheck();
      this.notifications.success(`Menge je Pizza für ${row.name} gespeichert.`);
    } catch (error) {
      this.notifications.error(
        backendMessage(error, 'Die Menge je Pizza konnte nicht gespeichert werden.'),
      );
    }
  }

  protected orderLabel(order: Order): string {
    return order.comment ? `${order.name}: ${order.comment}` : order.name;
  }

  protected percentage(row: CondimentRow): number {
    return this.calculation().percentage(row, Number(this.model.blendStatistics));
  }

  protected shownCategories(): [string, CondimentRow[]][] {
    if (!this.hideInactive()) {
      return this.categories;
    }
    return this.categories
      .map(([category, rows]): [string, CondimentRow[]] => [
        category,
        rows.filter((row) => row.active),
      ])
      .filter(([, rows]) => rows.length > 0);
  }

  protected hasActive(rows: CondimentRow[]): boolean {
    return rows.some((row) => row.active);
  }

  protected pizzasWith(row: CondimentRow): number {
    return this.calculation().pizzasWith(
      row,
      Number(this.model.blendStatistics),
      Number(this.model.estimatedNumberOfPizzas) || 0,
    );
  }

  protected amountCalculated(row: CondimentRow): number {
    return this.calculation().amountCalculated(
      row,
      Number(this.model.blendStatistics),
      Number(this.model.estimatedNumberOfPizzas) || 0,
    );
  }

  protected readonly doughSteps = DOUGH_STEPS;
  protected readonly moreSpices = MORE_SPICES.join(', ');

  protected get dough(): string[] {
    return doughFor(Number(this.model.estimatedNumberOfPizzas) || 0);
  }

  /** The shopping list as a recipe for the Paprika app, with the values currently in the form */
  protected async exportPaprika(): Promise<void> {
    const { name, date, estimatedNumberOfPizzas } = this.model;
    const title = date ? `${name} am ${formatDate(date, 'dd.MM.yyyy', 'en')}` : name;
    try {
      const recipe = await paprikaRecipe({
        uid: this.party()!.id.value,
        name: title,
        numberOfPizzas: Number(estimatedNumberOfPizzas) || 0,
        // Name of the website, see index.html
        recipeCategory: document.title,
        categories: this.categories.map(([category, rows]) => [
          category,
          rows
            .filter((row) => row.active)
            .map((row) => ({
              name: row.name,
              unit: row.unit ?? '',
              amount: parseAmount(row.amount),
              amountCalculated: this.amountCalculated(row),
            })),
        ]),
      });
      const url = URL.createObjectURL(new Blob([recipe], { type: 'application/paprikarecipe' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${title.replace(/[\\/:*?"<>|]/g, '-')}.paprikarecipe`;
      link.click();
      // Safari still reads the file after the click
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      this.notifications.error('Der Export ist fehlgeschlagen.');
    }
  }

  protected print(): void {
    window.print();
  }

  protected save(): void {
    const data: PartySave = {
      name: this.model.name,
      date: this.model.date,
      estimatedNumberOfPizzas: Number(this.model.estimatedNumberOfPizzas) || 0,
      blendStatistics: Number(this.model.blendStatistics),
      condiments: this.categories
        .flatMap(([, rows]) => rows)
        .filter((row) => row.active)
        .map((row): PartyCondiment => ({
          condimentId: row.id,
          amount: parseAmount(row.amount),
          rating: row.rating,
        })),
    };

    const party = this.party();
    const id = party?.id ?? { value: crypto.randomUUID() };
    const result = party
      ? this.partyApi.update(id, data)
      : this.partyApi.create({ ...data, id, key: crypto.randomUUID().substring(0, 8) });

    result.subscribe({
      next: async () => {
        this.notifications.success('Erfolgreich gespeichert');
        if (!party) {
          // The page stays open, saving again must not create the party a second time
          await this.router.navigate(['/event/edit', id.value], { replaceUrl: true });
        }
      },
      error: () => this.notifications.error('Speichern fehlgeschlagen'),
    });
  }
}

function parseAmount(amount: string): number | null {
  const value = parseFloat(String(amount).replace(',', '.'));
  return Number.isNaN(value) ? null : value;
}

export const partyResolver: ResolveFn<Party> = (route) =>
  inject(PartyApi).findOne(route.paramMap.get('partyId')!);

export const ordersResolver: ResolveFn<Order[]> = (route) =>
  inject(OrderApi).findForParty({ value: route.paramMap.get('partyId')! });
