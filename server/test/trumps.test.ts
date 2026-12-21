import { describe, expect, it } from 'vitest';
import { type Card, makeCard } from '../src/engine/cards.js';
import { TRUMP_ORDER, isTrump, trickCardStrength, trumpStrength, winnerOfTrick } from '../src/engine/trumps.js';

function card(id: string): Card {
  const rank = id.slice(0, -1) as Card['rank'];
  const suitChar = id.slice(-1);
  const suitMap: Record<string, Card['suit']> = { c: 'clubs', s: 'spades', h: 'hearts', d: 'diamonds' };
  const suit = suitMap[suitChar];
  if (!suit) throw new Error(`неизвестная масть в ${id}`);
  return makeCard(rank, suit);
}

describe('TRUMP_ORDER', () => {
  it('ровно 12 козырей в заданном порядке', () => {
    expect(TRUMP_ORDER).toEqual([
      '6c', 'Qc', 'Qs', 'Qh', 'Qd',
      'Jc', 'Js', 'Jh', 'Jd',
      'Ac', '10c', 'Kc',
    ]);
    expect(TRUMP_ORDER).toHaveLength(12);
  });

  it('все id уникальны', () => {
    expect(new Set(TRUMP_ORDER).size).toBe(12);
  });
});

describe('isTrump', () => {
  it('все 12 козырей — козыри', () => {
    for (const id of TRUMP_ORDER) {
      expect(isTrump(card(id))).toBe(true);
    }
  });

  it('не-козыри: K♠/K♥/K♦, A♠/A♥/A♦, 10♠/10♥/10♦, 6♠/6♥/6♦', () => {
    const nonTrumps = [
      'Ks', 'Kh', 'Kd', // короли не бубновый/пиковый/червовый козырь
      'As', 'Ah', 'Ad',
      '10s', '10h', '10d',
      '6s', '6h', '6d',
    ];
    for (const id of nonTrumps) {
      expect(isTrump(card(id))).toBe(false);
    }
  });

  it('Q и J всех мастей — козыри (permanent trumps)', () => {
    // В этой игре козыри фиксированы: Q♠ Q♥ Q♦ J♠ J♥ J♦ входят в TRUMP_ORDER.
    expect(isTrump(card('Qs'))).toBe(true);
    expect(isTrump(card('Qh'))).toBe(true);
    expect(isTrump(card('Qd'))).toBe(true);
    expect(isTrump(card('Js'))).toBe(true);
    expect(isTrump(card('Jh'))).toBe(true);
    expect(isTrump(card('Jd'))).toBe(true);
  });
});

describe('trumpStrength', () => {
  it('6c=0 … Kc=11 (меньше = сильнее)', () => {
    expect(trumpStrength(card('6c'))).toBe(0);
    expect(trumpStrength(card('Qc'))).toBe(1);
    expect(trumpStrength(card('Qs'))).toBe(2);
    expect(trumpStrength(card('Qh'))).toBe(3);
    expect(trumpStrength(card('Qd'))).toBe(4);
    expect(trumpStrength(card('Jc'))).toBe(5);
    expect(trumpStrength(card('Js'))).toBe(6);
    expect(trumpStrength(card('Jh'))).toBe(7);
    expect(trumpStrength(card('Jd'))).toBe(8);
    expect(trumpStrength(card('Ac'))).toBe(9);
    expect(trumpStrength(card('10c'))).toBe(10);
    expect(trumpStrength(card('Kc'))).toBe(11);
  });

  it('не-козырь => -1', () => {
    expect(trumpStrength(card('As'))).toBe(-1);
    expect(trumpStrength(card('6d'))).toBe(-1);
    expect(trumpStrength(card('Kh'))).toBe(-1);
    expect(trumpStrength(card('10s'))).toBe(-1);
  });

  it('сила монотонна по TRUMP_ORDER', () => {
    for (let i = 1; i < TRUMP_ORDER.length; i++) {
      expect(trumpStrength(card(TRUMP_ORDER[i]!))).toBeGreaterThan(trumpStrength(card(TRUMP_ORDER[i - 1]!)));
    }
  });
});

describe('trickCardStrength', () => {
  it('козырь всегда сильнее любой нетузевой карты масти взятки', () => {
    // Самый слабый козырь Kc (11) бьёт самый сильный туз нетузевой масти (100).
    expect(trickCardStrength(card('Kc'), 'spades')).toBe(11);
    expect(trickCardStrength(card('As'), 'spades')).toBe(100);
    expect(trickCardStrength(card('Kc'), 'spades')).toBeLessThan(trickCardStrength(card('As'), 'spades'));
  });

  it('карта масти взятки: A > 10 > K > 6 (100 + сила ранга)', () => {
    expect(trickCardStrength(card('As'), 'spades')).toBe(100);
    expect(trickCardStrength(card('10s'), 'spades')).toBe(101);
    expect(trickCardStrength(card('Ks'), 'spades')).toBe(102);
    expect(trickCardStrength(card('6s'), 'spades')).toBe(103);
    expect(trickCardStrength(card('Ah'), 'hearts')).toBe(100);
    expect(trickCardStrength(card('6h'), 'hearts')).toBe(103);
  });

  it('off-suit нетузевая проигрывает (1000)', () => {
    expect(trickCardStrength(card('6d'), 'spades')).toBe(1000);
    expect(trickCardStrength(card('Kh'), 'spades')).toBe(1000);
    expect(trickCardStrength(card('Ad'), 'hearts')).toBe(1000);
  });

  it('любой козырь (0..11) сильнее любой карты масти взятки (100..103)', () => {
    // Любая нетузевая карта масти (100..103) слабее любого козыря (0..11).
    for (const id of TRUMP_ORDER) {
      expect(trickCardStrength(card(id), 'spades')).toBeLessThan(100);
    }
  });

  it('между собой козыри сравниваются по силе (меньше = сильнее)', () => {
    expect(trickCardStrength(card('6c'), 'spades')).toBeLessThan(trickCardStrength(card('Qc'), 'spades'));
    expect(trickCardStrength(card('Qc'), 'spades')).toBeLessThan(trickCardStrength(card('Kc'), 'spades'));
  });
});

describe('winnerOfTrick', () => {
  it('все карты масти взятки — побеждает старшая (A♠ > K♠ > 10♠ > 6♠)', () => {
    const plays = [
      { card: card('6s'), player: 0 },
      { card: card('Ks'), player: 1 },
      { card: card('As'), player: 2 },
      { card: card('10s'), player: 3 },
    ];
    expect(winnerOfTrick(plays, 'spades')).toBe('As');
  });

  it('козырь бьёт нетузевые: Kc забирает взятку с A♠', () => {
    const plays = [
      { card: card('As'), player: 0 },
      { card: card('6d'), player: 1 },
      { card: card('Kc'), player: 2 },
      { card: card('Kh'), player: 3 },
    ];
    expect(winnerOfTrick(plays, 'spades')).toBe('Kc');
  });

  it('самый сильный козырь 6c побеждает остальные козыри и нетузевые', () => {
    const plays = [
      { card: card('Qc'), player: 0 },
      { card: card('6c'), player: 1 },
      { card: card('Ac'), player: 2 },
      { card: card('Jd'), player: 3 },
    ];
    expect(winnerOfTrick(plays, 'spades')).toBe('6c');
  });

  it('порядок карт в взятке не важен (перестановка не меняет победителя)', () => {
    const plays = [
      { card: card('As'), player: 0 },
      { card: card('Qd'), player: 1 },
      { card: card('6h'), player: 2 },
      { card: card('Ks'), player: 3 },
    ];
    const expected = winnerOfTrick(plays, 'spades');
    expect(expected).toBe('Qd');
    // переставим
    const reversed = [...plays].reverse();
    expect(winnerOfTrick(reversed, 'spades')).toBe(expected);
  });

  it('взятка без козырей: побеждает туз масти взятки', () => {
    const plays = [
      { card: card('Kh'), player: 0 },
      { card: card('Ah'), player: 1 },
      { card: card('10h'), player: 2 },
      { card: card('6d'), player: 3 },
    ];
    expect(winnerOfTrick(plays, 'hearts')).toBe('Ah');
  });

  it('все карты off-suit и не козыри — побеждает первая сыгранная', () => {
    const plays = [
      { card: card('6d'), player: 0 },
      { card: card('Kh'), player: 1 },
      { card: card('Ad'), player: 2 },
    ];
    expect(winnerOfTrick(plays, 'spades')).toBe('6d');
  });

  it('одна карта — она побеждает', () => {
    expect(winnerOfTrick([{ card: card('Ks'), player: 0 }], 'spades')).toBe('Ks');
  });
});
