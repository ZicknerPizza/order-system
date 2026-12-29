import { doughFor } from './dough';

/** One condiment of the shopping list */
export interface PaprikaIngredient {
  name: string;
  unit: string;
  /** Amount entered by hand, null if there is none */
  amount: number | null;
  /** Used without an amount entered by hand */
  amountCalculated: number;
}

export interface PaprikaParty {
  uid: string;
  name: string;
  numberOfPizzas: number;
  categories: [string, PaprikaIngredient[]][];
}

/** One line per ingredient, Paprika shows lines ending with a colon as headings. */
export function paprikaIngredients(party: PaprikaParty): string {
  const sections = party.categories
    .filter(([, ingredients]) => ingredients.length > 0)
    .map(([category, ingredients]) => [
      `${category}:`,
      ...ingredients.map(({ name, unit, amount, amountCalculated }) =>
        ingredientLine(amount ?? round(amountCalculated), unit, name, amount !== null),
      ),
    ]);
  if (party.numberOfPizzas > 0) {
    const dough = doughFor(party.numberOfPizzas);
    sections.unshift([
      'Pizzateig:',
      ingredientLine(round(dough.flourKg * 1000), 'g', 'Mehl'),
      ingredientLine(round(dough.waterMl), 'ml', 'Wasser'),
      ingredientLine(round(dough.yeastG), 'g', 'Hefe'),
      ingredientLine(round(dough.saltG), 'g', 'Salz'),
    ]);
  }
  return sections.flat().join('\n');
}

/** Content of a .paprikarecipe file: the recipe as JSON, compressed with gzip. */
export async function paprikaRecipe(party: PaprikaParty, now = new Date()): Promise<ArrayBuffer> {
  const recipe = {
    uid: party.uid.toUpperCase(),
    name: party.name,
    servings: party.numberOfPizzas > 0 ? `${party.numberOfPizzas} Pizzen` : '',
    ingredients: paprikaIngredients(party),
    directions:
      'Den Teig in Teiglinge zu je 300 g teilen, ausrollen, nach Wunsch belegen und backen.',
    notes: 'Weitere Gewürze: Oregano, Thymian, Majoran, Zimt, Pfeffer und Salz',
    // Paprika writes all fields into its own exports, so none is left out here
    description: '',
    nutritional_info: '',
    prep_time: '',
    cook_time: '',
    total_time: '',
    difficulty: '',
    source: '',
    source_url: '',
    image_url: null,
    photo: null,
    photo_large: null,
    photo_hash: null,
    photo_data: null,
    photos: [],
    categories: [],
    rating: 0,
    created: now.toISOString().substring(0, 19).replace('T', ' '),
  };
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify(recipe)),
  );
  const json = JSON.stringify({
    ...recipe,
    hash: [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join(''),
  });
  return new Response(
    new Response(json).body!.pipeThrough(new CompressionStream('gzip')),
  ).arrayBuffer();
}

/** Without a known amount only the name, a zero entered by hand stays visible */
function ingredientLine(amount: number, unit: string, name: string, showZero = false): string {
  return amount === 0 && !showZero ? name : [amount, unit, name].filter((p) => p !== '').join(' ');
}

/** Nobody weighs tenths of a gram, only small amounts keep one decimal place */
function round(amount: number): number {
  return amount >= 10 ? Math.round(amount) : Math.round(amount * 10) / 10;
}
