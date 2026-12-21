/** Сuit'ы игральных карт. */
export type Suit = 'clubs' | 'spades' | 'hearts' | 'diamonds';

/** Ранги в колоде из 24 карт: 6, 10, J, Q, K, A. */
export type Rank = '6' | '10' | 'J' | 'Q' | 'K' | 'A';

export interface Card {
  /** Уникальный id вида "Qs" (ранг + suit). */
  id: string;
  rank: Rank;
  suit: Suit;
}

/** Очки карты: A=11, 10=10, K=4, Q=3, J=2, 6=0. */
export const CARD_POINTS: Record<Rank, number> = {
  A: 11,
  10: 10,
  K: 4,
  Q: 3,
  J: 2,
  6: 0,
};

/** Сумма очков одной масти (30). */
export const SUIT_POINTS = 30;
/** Всего очков в колоде (120). */
export const DECK_POINTS = 120;

const SUIT_ORDER: Suit[] = ['clubs', 'spades', 'hearts', 'diamonds'];
const RANK_ORDER: Rank[] = ['6', '10', 'J', 'Q', 'K', 'A'];

export function cardId(rank: Rank, suit: Suit): string {
  const suitChar = { clubs: 'c', spades: 's', hearts: 'h', diamonds: 'd' }[suit];
  return `${rank}${suitChar}`;
}

/** Символ масти для отображения. */
export const SUIT_SYMBOL: Record<Suit, string> = {
  clubs: '♣',
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
};

export function cardLabel(card: Card): string {
  return `${card.rank}${SUIT_SYMBOL[card.suit]}`;
}

export function makeCard(rank: Rank, suit: Suit): Card {
  return { id: cardId(rank, suit), rank, suit };
}

/** Стабильный порядок сортировки карт в руке: масти ♣♠♥♦, ранги 6,10,J,Q,K,A. */
export function sortCards(cards: Card[]): Card[] {
  return [...cards].sort((a, b) => {
    const s = SUIT_ORDER.indexOf(a.suit) - SUIT_ORDER.indexOf(b.suit);
    if (s !== 0) return s;
    return RANK_ORDER.indexOf(a.rank) - RANK_ORDER.indexOf(b.rank);
  });
}
