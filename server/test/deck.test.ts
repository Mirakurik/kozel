import { describe, expect, it } from 'vitest';
import { type Card, CARD_POINTS, sortCards } from '../src/engine/cards.js';
import { createDeck, deal, shuffle } from '../src/engine/deck.js';

/** Детерминированный rng (mulberry32) для воспроизводимых тестов. */
function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ids(cards: Card[]): string[] {
  return cards.map((c) => c.id);
}

describe('createDeck', () => {
  it('ровно 24 карты', () => {
    expect(createDeck()).toHaveLength(24);
  });

  it('все id уникальны', () => {
    const deck = createDeck();
    expect(new Set(ids(deck)).size).toBe(24);
  });

  it('содержит каждую комбинацию ранг×масть ровно один раз', () => {
    const deck = createDeck();
    const ranks = ['6', '10', 'J', 'Q', 'K', 'A'] as const;
    const suits = ['clubs', 'spades', 'hearts', 'diamonds'] as const;
    for (const suit of suits) {
      for (const rank of ranks) {
        const matches = deck.filter((c) => c.rank === rank && c.suit === suit);
        expect(matches).toHaveLength(1);
        expect(matches[0]!.id).toBe(`${rank}${suit[0]}`);
      }
    }
  });

  it('сумма очков колоды = 120', () => {
    const total = createDeck().reduce((sum, c) => sum + CARD_POINTS[c.rank], 0);
    expect(total).toBe(120);
  });
});

describe('shuffle', () => {
  it('не мутирует входной массив', () => {
    const deck = createDeck();
    const snapshot = ids(deck);
    const shuffled = shuffle(deck, seededRng(42));
    expect(ids(deck)).toEqual(snapshot);
    expect(shuffled).not.toBe(deck);
  });

  it('сохраняет состав (те же 24 карты, без потерь и дублей)', () => {
    const deck = createDeck();
    const shuffled = shuffle(deck, seededRng(7));
    expect(shuffled).toHaveLength(24);
    expect([...ids(shuffled)].sort()).toEqual([...ids(deck)].sort());
    expect(new Set(ids(shuffled)).size).toBe(24);
  });

  it('детерминирован при своей rng: одно и то же зерно → один и тот же результат', () => {
    const deck = createDeck();
    const first = shuffle(deck, seededRng(123));
    const second = shuffle(deck, seededRng(123));
    expect(ids(first)).toEqual(ids(second));
  });

  it('разные семена, как правило, дают разные последовательности', () => {
    const deck = createDeck();
    const a = ids(shuffle(deck, seededRng(1)));
    const b = ids(shuffle(deck, seededRng(2)));
    expect(a).not.toEqual(b);
  });

  it('порядок может отличаться от исходного (перемешивание реально работает)', () => {
    const deck = createDeck();
    // Ищем seed, гарантированно меняющий порядок для Fisher–Yates на 24 элементах
    let changed = false;
    for (let seed = 0; seed < 20 && !changed; seed++) {
      changed = ids(shuffle(deck, seededRng(seed))).join() !== ids(deck).join();
    }
    expect(changed).toBe(true);
  });
});

describe('deal', () => {
  it('раздаёт 4 игрокам по 6 карт из полной колоды', () => {
    const hands = deal(createDeck(), 4);
    expect(hands).toHaveLength(4);
    for (const hand of hands) {
      expect(hand).toHaveLength(6);
    }
  });

  it('все 24 карты розданы, без дублей', () => {
    const hands = deal(createDeck(), 4);
    const all = hands.flat();
    expect(all).toHaveLength(24);
    expect(new Set(ids(all)).size).toBe(24);
    expect([...ids(all)].sort()).toEqual([...ids(createDeck())].sort());
  });

  it('каждая рука отсортирована по коду (масти ♣♠♥♦, ранги 6,10,J,Q,K,A)', () => {
    const hands = deal(createDeck(), 4);
    for (const hand of hands) {
      expect(hand).toEqual(sortCards(hand));
    }
  });

  it('руки непустые и различаются между игроками', () => {
    const hands = deal(createDeck(), 4);
    for (const hand of hands) {
      expect(hand.length).toBeGreaterThan(0);
    }
    const first = ids(hands[0]!).sort().join();
    for (let i = 1; i < hands.length; i++) {
      expect(ids(hands[i]!).sort().join()).not.toBe(first);
    }
  });

  it('раздача при 3 игроках по 8 карт: руки сортируются, лишние карты не раздаются', () => {
    const hands = deal(createDeck(), 3, 8);
    expect(hands).toHaveLength(3);
    for (const hand of hands) {
      expect(hand).toHaveLength(8);
      expect(hand).toEqual(sortCards(hand));
    }
    expect(hands.flat()).toHaveLength(24);
  });

  it('perPlayer ограничивает раздачу: deal(deck, 4, 3) даёт руки по 3, остальные карты не розданы', () => {
    const hands = deal(createDeck(), 4, 3);
    expect(hands.map((h) => h.length)).toEqual([3, 3, 3, 3]);
    expect(hands.flat()).toHaveLength(12);
  });

  it('раздача детерминирована при фиксированном входе', () => {
    const deck = createDeck();
    expect(ids(deal(deck, 4)[0]!)).toEqual(ids(deal(createDeck(), 4)[0]!));
  });
});
