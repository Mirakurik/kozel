import { describe, expect, it } from 'vitest';
import { type Card, makeCard } from '../src/engine/cards.js';
import { isLegalPlay } from '../src/engine/trick.js';

const c6s = makeCard('6', 'spades');
const cAs = makeCard('A', 'spades');
const cQs = makeCard('Q', 'spades');
const cJs = makeCard('J', 'spades');
const c10s = makeCard('10', 'spades');
const c6h = makeCard('6', 'hearts');
const cKh = makeCard('K', 'hearts');
const cQh = makeCard('Q', 'hearts');
const c6d = makeCard('6', 'diamonds');
const c10d = makeCard('10', 'diamonds');
const cAd = makeCard('A', 'diamonds');
const cJd = makeCard('J', 'diamonds');
const cQd = makeCard('Q', 'diamonds');
const c6c = makeCard('6', 'clubs');
const cQc = makeCard('Q', 'clubs');
const c10c = makeCard('10', 'clubs');
const cKc = makeCard('K', 'clubs');
const cJc = makeCard('J', 'clubs');
const cAc = makeCard('A', 'clubs');

const play = (hand: Card[], card: Card, ledCard: Card | null, mustTrumpWhenVoid = false) =>
  isLegalPlay(hand, card, ledCard, mustTrumpWhenVoid);

describe('isLegalPlay: базовые правила', () => {
  it('карта не в руке → ход нелегален', () => {
    const hand = [c6s, c6h];
    expect(play(hand, cAs, null)).toBe(false);
    expect(play(hand, cQc, cAs)).toBe(false);
  });

  it('ведущий ход (ledCard = null) → любая карта из руки', () => {
    const hand = [c6s, cQc, cKh];
    for (const card of hand) {
      expect(play(hand, card, null)).toBe(true);
    }
  });
});

describe('isLegalPlay: ведут не-козырь ♠♥♦ (ранги 6/10/K/A)', () => {
  const hand: Card[] = [cAs, c10s, c6h, cQc];

  it('отыгрыш обычной картой ведущей масти → легален', () => {
    expect(play(hand, cAs, cAs)).toBe(true);
    expect(play(hand, c10s, cAs)).toBe(true);
  });

  it('карта другой масти при наличии нужной → нелегальна', () => {
    expect(play(hand, c6h, cAs)).toBe(false);
    expect(play(hand, cQc, cAs)).toBe(false);
  });

  it('Q/J ведущей масти — козыри, «отыграться» ими нельзя', () => {
    // В руке нет обычных ♠? нет — есть. Тогда Q♠ (козырь♠) запрещён.
    const handWithQs: Card[] = [cAs, cQs, cJs];
    expect(play(handWithQs, cQs, cAs)).toBe(false);
    expect(play(handWithQs, cJs, cAs)).toBe(false);
    // А обычная ♠ из той же руки — легальна.
    expect(play(handWithQs, cAs, cAs)).toBe(true);
  });

  it('отвал по ♠ (обычных ♠ нет, mustTrumpWhenVoid=false) → любая карта', () => {
    const voidHand: Card[] = [cQs, cKh, c6c]; // Q♠ — козырь, обычных ♠ нет
    expect(play(voidHand, cKh, cAs, false)).toBe(true);
    expect(play(voidHand, c6c, cAs, false)).toBe(true);
    expect(play(voidHand, cQs, cAs, false)).toBe(true);
  });

  it('отвал по ♠, mustTrumpWhenVoid=true и козыри есть → только козырь', () => {
    const voidHand: Card[] = [cQs, cKh, c6c];
    expect(play(voidHand, cQs, cAs, true)).toBe(true);
    expect(play(voidHand, c6c, cAs, true)).toBe(true);
    expect(play(voidHand, cKh, cAs, true)).toBe(false);
  });

  it('полный отвал масти (mustTrumpWhenVoid=true, козырей нет) → любая карта', () => {
    const noTrumpHand: Card[] = [cAs, c10s, c6d]; // нет ♥ и нет козырей
    for (const card of noTrumpHand) {
      expect(play(noTrumpHand, card, c6h, true)).toBe(true);
    }
    // Карта вне руки по-прежнему нелегальна.
    expect(play(noTrumpHand, cKh, c6h, true)).toBe(false);
  });
});

describe('isLegalPlay: ведут козырь (любой из 12 козырей)', () => {
  it('ход 6♣ — есть козыри → обязаны ходить козырем', () => {
    const hand: Card[] = [c6s, cQc, cKh];
    expect(play(hand, cQc, c6c)).toBe(true);
    expect(play(hand, c6s, c6c)).toBe(false);
    expect(play(hand, cKh, c6c)).toBe(false);
  });

  it('ход J♦ (постоянный козырь) — обязаны ходить козырем', () => {
    // Баг из живого теста: при ходе J♦ ♦ считалась обычным мастёй.
    const hand: Card[] = [c6s, cQs, cKh];
    expect(play(hand, cQs, cJd)).toBe(true); // Q♠ — козырь
    expect(play(hand, c6s, cJd)).toBe(false);
    expect(play(hand, cKh, cJd)).toBe(false);
  });

  it('ход Q♥ (постоянный козырь) — обязаны ходить козырем', () => {
    const hand: Card[] = [c6d, c10s, c6c];
    expect(play(hand, c6c, cQh)).toBe(true);
    expect(play(hand, c6d, cQh)).toBe(false);
    expect(play(hand, c10s, cQh)).toBe(false);
  });

  it('ход Q♦ — обязаны ходить козырем, ♦Q в руке не «отыгрывается» как масть', () => {
    const hand: Card[] = [cQd, c10d, c6d]; // все ♦, но Q♦ — козырь
    expect(play(hand, cQd, cJd)).toBe(true); // сам козырь
    expect(play(hand, c10d, cJd)).toBe(false); // 10♦ — не козырь
    expect(play(hand, c6d, cJd)).toBe(false); // 6♦ — не козырь
  });

  it('достаточно любого козыря, не только треф', () => {
    const hand: Card[] = [c6s, cJs, cKh];
    expect(play(hand, cJs, cQc)).toBe(true); // J♠ — козырь
    expect(play(hand, c6s, cQc)).toBe(false);
    expect(play(hand, cKh, cQc)).toBe(false);
  });

  it('козырей нет → любая карта легальна', () => {
    const noTrumpHand: Card[] = [cAs, c10s, cKh, c6d];
    for (const card of noTrumpHand) {
      expect(play(noTrumpHand, card, cJd)).toBe(true);
      expect(play(noTrumpHand, card, c6c)).toBe(true);
    }
  });

  it('единственный козырь 6♣ обязателен к ходу', () => {
    const hand: Card[] = [c6c, cAs, cKh];
    expect(play(hand, c6c, cJd)).toBe(true);
    expect(play(hand, cAs, cJd)).toBe(false);
    expect(play(hand, cKh, cJd)).toBe(false);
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
    // Ведут 6♥, обязаны отыграться, но forced = 6♣ → легальна только 6♣.
    expect(isLegalPlay(hand, c6c, c6h, false, '6c')).toBe(true);
    expect(isLegalPlay(hand, c6h, c6h, false, '6c')).toBe(false);
  });

  it('forced-карты нет в руке → ход нелегален', () => {
    const hand: Card[] = [cAs];
    expect(isLegalPlay(hand, cAs, null, false, 'Ad')).toBe(false);
  });
});