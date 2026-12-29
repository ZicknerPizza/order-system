/** Recipe for 8 pizzas, amounts in grams */
const RECIPE_PIZZAS = 8;
const RECIPE: [string, number][] = [
  ['Dinkelmehl dunkel (Type 1050)', 500],
  ['Dinkelmehl hell (Type 630)', 1000],
  ['Wasser', 865],
  ['Zitronensaft', 45],
  ['Salz', 20],
  ['Frischhefe', 14],
];

export const DOUGH_STEPS = [
  'Alle Zutaten 5 Minuten auf niedrigster und 5 Minuten auf zweiter Stufe verkneten.',
  '1 Stunde bei Raumtemperatur (ca. 20°C) ruhen lassen.',
  'Den Teig dehnen und falten.',
  'Für ca. 24-72 Stunden bei 4°C im Kühlschrank aufbewahren. Wenn der Teig nicht verbraucht wird, nach jeweils 24 Stunden ausstoßen (Gas ausdrücken bzw. kurz durchkneten).',
];

/** Always needed, but not among the condiments that can be ordered */
export const MORE_SPICES = ['Oregano', 'Thymian', 'Majoran', 'Zimt', 'Pfeffer', 'Salz'];

/** Ingredients of the dough for the given number of pizzas (300 g each), one line each */
export function doughFor(numberOfPizzas: number): string[] {
  return RECIPE.map(
    ([name, amount]) => `${roundAmount((amount / RECIPE_PIZZAS) * numberOfPizzas)} g ${name}`,
  );
}

/** Nobody weighs tenths of a gram, only small amounts keep one decimal place */
export function roundAmount(amount: number): number {
  return amount >= 10 ? Math.round(amount) : Math.round(amount * 10) / 10;
}
