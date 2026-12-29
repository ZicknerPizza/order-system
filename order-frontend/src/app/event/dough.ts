/** Ingredients of the dough for the given number of pizzas (300 g each) */
export function doughFor(numberOfPizzas: number) {
  return {
    flourKg: (1.5 / 8) * numberOfPizzas,
    waterMl: (820 / 8) * numberOfPizzas,
    yeastG: (40 / 12) * numberOfPizzas,
    saltG: (30 / 8) * numberOfPizzas,
  };
}
