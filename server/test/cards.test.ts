import { describe, expect, it } from 'vitest';
import {
  type Card,
  type Rank,
  type Suit,
  CARD_POINTS,
  DECK_POINTS,
  SUIT_POINTS,
  SUIT_SYMBOL,
  cardId,
  cardLabel,
  makeCard,
  sortCards,
} from '../src/engine/cards.js';

const RANKS: Rank[] = ['6', '10', 'J', 'Q', 'K', 'A'];
const SUITS: Suit[] = ['clubs', 'spades', 'hearts', 'diamonds'];

describe('CARD_POINTS', () => {
  it('очковость рангов: A=11, 10=10, K=4, Q=3, J=2, 6=0', () => {
    expect(CARD_POINTS).toEqual({ A: 11, 10: 10, K: 4, Q: 3, J: 2, 6: 0 });
  });

  it('сумма очков одной масти = 30 (SUIT_POINTS)', () => {
    const suitSum = RANKS.reduce((sum, r) => sum + CARD_POINTS[r], 0);
    expect(suitSum).toBe(SUIT_POINTS);
    expect(SUIT_POINTS).toBe(30);
  });

  it('сумма очков колоды = 120 (DECK_POINTS = 4 × 30)', () => {
    expect(DECK_POINTS).toBe(120);
    expect(DECK_POINTS).toBe(SUIT_POINTS * 4);
  });
});

describe('cardId / формат id', () => {
  it('формат "ранг+буква масти": Qd, 10c, 6s, Ah', () => {
    expect(cardId('Q', 'diamonds')).toBe('Qd');
    expect(cardId('10', 'clubs')).toBe('10c');
    expect(cardId('6', 'spades')).toBe('6s');
    expect(cardId('A', 'hearts')).toBe('Ah');
  });

  it('буквы мастей: c/s/h/d', () => {
    expect(cardId('K', 'clubs')).toBe('Kc');
    expect(cardId('J', 'spades')).toBe('Js');
    expect(cardId('6', 'hearts')).toBe('6h');
    expect(cardId('A', 'diamonds')).toBe('Ad');
  });

  it('makeCard строит id через cardId и сохраняет rank/suit', () => {
    const card = makeCard('Q', 'diamonds');
    expect(card).toEqual({ id: 'Qd', rank: 'Q', suit: 'diamonds' });
    expect(makeCard('10', 'clubs').id).toBe('10c');
  });

  it('makeCard возвращает новый объект при каждом вызове', () => {
    const a = makeCard('A', 'spades');
    const b = makeCard('A', 'spades');
    expect(a).toEqual(b);
    expect(a).not.toBe(b);
  });
});

describe('SUIT_SYMBOL', () => {
  it('символы мастей ♣♠♥♦', () => {
    expect(SUIT_SYMBOL).toEqual({
      clubs: '♣',
      spades: '♠',
      hearts: '♥',
      diamonds: '♦',
    });
  });

  it('cardLabel = ранг + символ масти', () => {
    expect(cardLabel(makeCard('Q', 'clubs'))).toBe('Q♣');
    expect(cardLabel(makeCard('10', 'diamonds'))).toBe('10♦');
    expect(cardLabel(makeCard('6', 'spades'))).toBe('6♠');
    expect(cardLabel(makeCard('A', 'hearts'))).toBe('A♥');
  });
});

describe('sortCards', () => {
  /** Собираем руку в случайном (неотсортированном) порядке. */
  function hand(ids: string[]): Card[] {
    const byId = new Map<string, Card>();
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        const c = makeCard(rank, suit);
        byId.set(c.id, c);
      }
    }
    return ids.map((id) => {
      const c = byId.get(id);
      if (!c) throw new Error(`нет карты ${id}`);
      return c;
    });
  }

  it('порядок мастей ♣♠♥♦, внутри масти ранги 6,10,J,Q,K,A', () => {
    // Полная колода в фиксированном «перемешанном» порядке.
    const shuffled = hand([
      'Ad', 'Kc', '6s', 'Qh', '10d', 'Jc', 'Ac', '6h', 'Qs', 'Kh', '10c', 'Js',
      '6c', '10s', 'Qd', 'Kd', 'Ah', 'Jd', '6d', 'Qc', 'Ks', '10h', 'Jh', 'As',
    ]);
    const sorted = sortCards(shuffled);
    expect(sorted.map((c) => c.id)).toEqual([
      '6c', '10c', 'Jc', 'Qc', 'Kc', 'Ac', // ♣
      '6s', '10s', 'Js', 'Qs', 'Ks', 'As', // ♠
      '6h', '10h', 'Jh', 'Qh', 'Kh', 'Ah', // ♥
      '6d', '10d', 'Jd', 'Qd', 'Kd', 'Ad', // ♦
    ]);
  });

  it('сортировка всей колоды даёт детерминированный порядок', () => {
    const deck: Card[] = [];
    for (const suit of SUITS) {
      for (const rank of RANKS) deck.push(makeCard(rank, suit));
    }
    const sorted = sortCards(deck);
    expect(sorted).toEqual(sortCards(sorted));
    expect(sorted.map((c) => c.id)).toEqual(hand([
      '6c', '10c', 'Jc', 'Qc', 'Kc', 'Ac',
      '6s', '10s', 'Js', 'Qs', 'Ks', 'As',
      '6h', '10h', 'Jh', 'Qh', 'Kh', 'Ah',
      '6d', '10d', 'Jd', 'Qd', 'Kd', 'Ad',
    ]).map((c) => c.id));
  });

  it('не мутирует входной массив (копирует перед сортировкой)', () => {
    const input = hand(['Ad', '6c', 'Ks', 'Qh']);
    const snapshot = input.map((c) => c.id);
    const sorted = sortCards(input);
    // входной массив остался в исходном порядке
    expect(input.map((c) => c.id)).toEqual(snapshot);
    // результат — другой массив, отсортированный
    expect(sorted).not.toBe(input);
    expect(sorted.map((c) => c.id)).toEqual(['6c', 'Ks', 'Qh', 'Ad']);
  });

  it('пустой массив и массив из одной карты', () => {
    expect(sortCards([])).toEqual([]);
    const one = [makeCard('A', 'diamonds')];
    expect(sortCards(one).map((c) => c.id)).toEqual(['Ad']);
  });
});
