/** A card is a number: deck × 52 + suit × 13 + (rank − 1). Suits: clubs, diamonds, hearts, spades. */
export const suitOf = (card: number): number => Math.floor((card % 52) / 13);
export const rankOf = (card: number): number => (card % 13) + 1;
