import { describe, expect, it } from 'vitest';
import { type Card, makeCard } from '../src/engine/cards.js';
import { isLegalPlay, ledSuitIsTrump } from '../src/engine/trick.js';

const c6s = makeCard('6', 'spades');
const cAs = makeCard('A', 'spades');
const cQs = makeCard('Q', 'spades');
const cJs = makeCard('J', 'spades');
const c10s = makeCard('10', 'spades');
const c6h = makeCard('6', 'hearts');
const cKh = makeCard('K', 'hearts');
const cQh = makeCard('Q', 'hearts');
const c6d = makeCard('6', 'diamonds');
const cAd = makeCard('A', 'diamonds');
const c6c = makeCard('6', 'clubs');
const cQc = makeCard('Q', 'clubs');
const c10c = makeCard('10', 'clubs');
const cKc = makeCard('K', 'clubs');
const cJc = makeCard('J', 'clubs');
const cAc = makeCard('A', 'clubs');

const play = (hand: Card[], card: Card, ledSuit: Card['suit'] | null, mustTrumpWhenVoid = false) =>
  isLegalPlay(hand, card, ledSuit, mustTrumpWhenVoid);

describe('ledSuitIsTrump', () => {
  it('трефы — единственная козырная масть', () => {
    expect(ledSuitIsTrump('clubs')).toBe(true);
  });

  it('остальные масти не козырные', () => {
    expect(ledSuitIsTrump('spades')).toBe(false);
    expect(ledSuitIsTrump('hearts')).toBe(false);
    expect(ledSuitIsTrump('diamonds')).toBe(false);
  });
});

describe('isLegalPlay: базовые правила', () => {
  it('карта не в руке → ход нелегален', () => {
    const hand = [c6s, c6h];
    expect(play(hand, cAs, null)).toBe(false);
    expect(play(hand, cQc, 'spades')).toBe(false);
  });

  it('ведущий ход (ledSuit = null) → любая карта из руки', () => {
    const hand = [c6s, cQc, cKh];
    for (const card of hand) {
      expect(play(hand, card, null)).toBe(true);
    }
  });
});

describe('isLegalPlay: ведут обычную масть (♠♥♦)', () => {
  const hand: Card[] = [cAs, c10s, c6h, cQc];

  it('отыгрыш обычной картой ведущей масти → легален', () => {
    expect(play(hand, cAs, 'spades')).toBe(true);
    expect(play(hand, c10s, 'spades')).toBe(true);
  });

  it('карта другой масти при наличии нужной → нелегальна', () => {
    expect(play(hand, c6h, 'spades')).toBe(false);
    expect(play(hand, cQc, 'spades')).toBe(false);
  });

  it('Q/J ведущей масти — козыри, «отыграться» ими нельзя', () => {
    // В руке нет обычных ♠? нет — есть. Тогда Q♠ (козырь♠) запрещён.
    const handWithQs: Card[] = [cAs, cQs, cJs];
    expect(play(handWithQs, cQs, 'spades')).toBe(false);
    expect(play(handWithQs, cJs, 'spades')).toBe(false);
    // А обычная ♠ из той же руки — легальна.
    expect(play(handWithQs, cAs, 'spades')).toBe(true);
  });

  it('отвал по ♠ (обычных ♠ нет, mustTrumpWhenVoid=false) → любая карта', () => {
    const voidHand: Card[] = [cQs, cKh, c6c]; // Q♠ — козырь, обычных ♠ нет
    expect(play(voidHand, cKh, 'spades', false)).toBe(true);
    expect(play(voidHand, c6c, 'spades', false)).toBe(true);
    expect(play(voidHand, cQs, 'spades', false)).toBe(true);
  });

  it('отвал по ♠, mustTrumpWhenVoid=true и козыри есть → только козырь', () => {
    const voidHand: Card[] = [cQs, cKh, c6c];
    expect(play(voidHand, cQs, 'spades', true)).toBe(true);
    expect(play(voidHand, c6c, 'spades', true)).toBe(true);
    expect(play(voidHand, cKh, 'spades', true)).toBe(false);
  });

  it('полный отвал масти (mustTrumpWhenVoid=true, козырей нет) → любая карта', () => {
    const noTrumpHand: Card[] = [cAs, c10s, c6d]; // нет ♥ и нет козырей
    for (const card of noTrumpHand) {
      expect(play(noTrumpHand, card, 'hearts', true)).toBe(true);
    }
    // Карта вне руки по-прежнему нелегальна.
    expect(play(noTrumpHand, cKh, 'hearts', true)).toBe(false);
  });
});

describe('isLegalPlay: ведут козырь (трефы)', () => {
  it('есть козыри → обязаны ходить козырем', () => {
    const hand: Card[] = [c6s, cQc, cKh];
    expect(play(hand, cQc, 'clubs')).toBe(true);
    expect(play(hand, c6s, 'clubs')).toBe(false);
    expect(play(hand, cKh, 'clubs')).toBe(false);
  });

  it('достаточно любого козыря, не только треф (Q♠ — козырь)', () => {
    const hand: Card[] = [c6s, cQs, cKh];
    expect(play(hand, cQs, 'clubs')).toBe(true);
    expect(play(hand, c6s, 'clubs')).toBe(false);
    expect(play(hand, cKh, 'clubs')).toBe(false);
  });

  it('козырей нет → любая карта легальна', () => {
    const noTrumpHand: Card[] = [cAs, c10s, cKh, c6d];
    for (const card of noTrumpHand) {
      expect(play(noTrumpHand, card, 'clubs')).toBe(true);
    }
  });

  it('единственный козырь 6♣ обязателен к ходу', () => {
    const hand: Card[] = [c6c, cAs, cKh];
    expect(play(hand, c6c, 'clubs')).toBe(true);
    expect(play(hand, cAs, 'clubs')).toBe(false);
  });
});

describe('isLegalPlay: принудительная карта (forcedCardId)', () => {
  it('разрешена только принудительная карта', () => {
    const hand: Card[] = [cAd, c6s, cQc];
    expect(isLegalPlay(hand, cAd, null, false, 'Ad')).toBe(true);
    expect(isLegalPlay(hand, c6s, null, false, 'Ad')).toBe(false);
    expect(isLegalPlay(hand, cQc, null, false, 'Ad')).toBe(false);
  });

  it('принудительная карта переопределяет правила масти', () => {
    const hand: Card[] = [cAs, c6h, c6c];
    // Ведут ♥, обязаны отыграться, но forced = 6♣ → легальна только 6♣.
    expect(isLegalPlay(hand, c6c, 'hearts', false, '6c')).toBe(true);
    expect(isLegalPlay(hand, c6h, 'hearts', false, '6c')).toBe(false);
  });

  it('forced-карты нет в руке → ход нелегален', () => {
    const hand: Card[] = [cAs];
    expect(isLegalPlay(hand, cAs, null, false, 'Ad')).toBe(false);
  });
});
