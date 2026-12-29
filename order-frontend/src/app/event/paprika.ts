import { DOUGH_STEPS, doughFor, MORE_SPICES, roundAmount } from './dough';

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
  /** Category of the recipe in Paprika */
  recipeCategory: string;
  categories: [string, PaprikaIngredient[]][];
}

/** Category of the condiments that go to the other spices */
const SPICE_CATEGORY = 'Gewürze';

/** One line per ingredient in three blocks: dough, condiments and all spices. */
export function paprikaIngredients(party: PaprikaParty): string {
  const lines = (spices: boolean) =>
    party.categories
      .filter(([category]) => (category === SPICE_CATEGORY) === spices)
      .flatMap(([, ingredients]) => ingredients.map(ingredientLine));
  const spiceNames = party.categories
    .filter(([category]) => category === SPICE_CATEGORY)
    .flatMap(([, ingredients]) => ingredients.map(({ name }) => name));
  return [
    party.numberOfPizzas > 0 ? doughFor(party.numberOfPizzas) : [],
    lines(false),
    [...lines(true), ...MORE_SPICES.filter((name) => !spiceNames.includes(name))],
  ]
    .filter((block) => block.length > 0)
    .map((block) => block.join('\n'))
    .join('\n\n');
}

/** Content of a .paprikarecipe file: the recipe as JSON, compressed with gzip. */
export async function paprikaRecipe(party: PaprikaParty, now = new Date()): Promise<ArrayBuffer> {
  const recipe = {
    uid: party.uid.toUpperCase(),
    name: party.name,
    servings: party.numberOfPizzas > 0 ? `${party.numberOfPizzas} Pizzen` : '',
    ingredients: paprikaIngredients(party),
    directions: DOUGH_STEPS.join('\n\n'),
    notes: '',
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
    categories: [party.recipeCategory],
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
function ingredientLine({ name, unit, amount, amountCalculated }: PaprikaIngredient): string {
  const value = amount ?? roundAmount(amountCalculated);
  return amount === null && value === 0
    ? name
    : [value, unit, name].filter((part) => part !== '').join(' ');
}
