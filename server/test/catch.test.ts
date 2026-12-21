import { describe, expect, it } from 'vitest';
import { makeCard } from '../src/engine/cards.js';
import { CATCHER_CARD, QUEEN_OF_CLUBS, checkQueenCatch } from '../src/engine/catch.js';

const QC = makeCard('Q', 'clubs');

/** Команды: места 0+2 — team 0, 1+3 — team 1. */
const TEAMS = [0, 1, 0, 1];

describe('checkQueenCatch', () => {
  it('константы: id Q♣ и 6♣', () => {
    expect(QUEEN_OF_CLUBS).toBe('Qc');
    expect(CATCHER_CARD).toBe('6c');
  });

  it('срабатывает: Q♣ уже на столе игрока противоположной команды, 6♣ (место 0) берёт', () => {
    // Q♣ легла seat 1 (team 1); 6♣ играет seat 0 (team 0) — разные команды.
    const plays = [
      { card: makeCard('A', 'spades'), player: 3 },
      { card: QC, player: 1 },
    ];
    expect(checkQueenCatch(plays, 0, TEAMS)).toBe(1);
  });

  it('срабатывает в обе стороны: Q♣ места 2, 6♣ места 3 — разные команды', () => {
    const plays = [{ card: QC, player: 2 }];
    expect(checkQueenCatch(plays, 3, TEAMS)).toBe(2);
  });

  it('НЕ срабатывает: 6♣ ведёт взятку — на столе пусто, Q♣ нет', () => {
    expect(checkQueenCatch([], 0, TEAMS)).toBeNull();
  });

  it('НЕ срабатывает: Q♣ ещё не легла (на столе только другие карты)', () => {
    const plays = [
      { card: makeCard('A', 'hearts'), player: 3 },
      { card: makeCard('10', 'spades'), player: 1 },
    ];
    expect(checkQueenCatch(plays, 0, TEAMS)).toBeNull();
  });

  it('НЕ срабатывает: Q♣ и 6♣ в одной команде (места 0 и 2)', () => {
    const plays = [{ card: QC, player: 2 }];
    expect(checkQueenCatch(plays, 0, TEAMS)).toBeNull();
  });

  it('НЕ срабатывает: Q♣ и 6♣ в одной команде (места 1 и 3)', () => {
    const plays = [{ card: QC, player: 3 }];
    expect(checkQueenCatch(plays, 1, TEAMS)).toBeNull();
  });

  it('возвращает seat игрока, сыгравшего Q♣', () => {
    const plays = [{ card: QC, player: 3 }];
    expect(checkQueenCatch(plays, 2, TEAMS)).toBe(3);
  });

  it('находит Q♣ не первым в списке played', () => {
    const plays = [
      { card: makeCard('K', 'diamonds'), player: 0 },
      { card: makeCard('A', 'clubs'), player: 1 },
      { card: QC, player: 1 },
    ];
    expect(checkQueenCatch(plays, 2, TEAMS)).toBe(1);
  });
});
