import { type Card, type Rank, type Suit, makeCard, sortCards } from './cards.js';

/** Полная колода из 24 карт: ранги 6,10,J,Q,K,A в 4 мастях. */
export function createDeck(): Card[] {
  const ranks: Rank[] = ['6', '10', 'J', 'Q', 'K', 'A'];
  const suits: Suit[] = ['clubs', 'spades', 'hearts', 'diamonds'];
  const deck: Card[] = [];
  for (const suit of suits) {
    for (const rank of ranks) {
      deck.push(makeCard(rank, suit));
    }
  }
  return deck;
}

/** Фишер–Йетс. */
export function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** Раздать всем игрокам по `perPlayer` карт (по умолчанию 6). Возвращает руки, отсортированные по порядку. */
export function deal(cards: Card[], players: number, perPlayer = 6): Card[][] {
  const hands: Card[][] = Array.from({ length: players }, () => []);
  // Раздаём не больше players * perPlayer карт (иначе весь остаток колоды уйдёт в руки).
  cards.slice(0, players * perPlayer).forEach((card, i) => {
    (hands[i % players] as Card[]).push(card);
  });
  return hands.map(sortCards);
}
