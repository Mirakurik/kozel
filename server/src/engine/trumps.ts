import { type Card } from './cards.js';

/**
 * 12 постоянных козырей (козырной масти нет), по убыванию силы:
 * 6♣ > Q♣ > Q♠ > Q♥ > Q♦ > J♣ > J♠ > J♥ > J♦ > A♣ > 10♣ > K♣
 */
export const TRUMP_ORDER: Card['id'][] = [
  '6c', 'Qc', 'Qs', 'Qh', 'Qd',
  'Jc', 'Js', 'Jh', 'Jd',
  'Ac', '10c', 'Kc',
];

/** Карта — козырь? */
export function isTrump(card: Card): boolean {
  return TRUMP_ORDER.includes(card.id);
}

/** Индекс силы козыря: меньше = сильнее. Не-козырь => -1. */
export function trumpStrength(card: Card): number {
  const idx = TRUMP_ORDER.indexOf(card.id);
  return idx;
}

/**
 * Сила карты в её масте (для обычных мастей ♠♥♦ без Q и J):
 * A > 10 > K > 6.
 */
const NORMAL_RANK_STRENGTH: Record<string, number> = {
  A: 0,
  10: 1,
  K: 2,
  6: 3,
};

/**
 * Сила карты при сравнении в контексте взятки:
 * - козырь всегда сильнее любой нетузевой карты (0..11);
 * - карта масти взятки — 100 + сила ранга в масти (A > 10 > K > 6);
 * - прочее (отвал не козырем) — 1000 (заведомо проигрывает).
 * Возвращает число: меньше = сильнее.
 */
export function trickCardStrength(card: Card, ledSuit: Card['suit']): number {
  if (isTrump(card)) {
    return trumpStrength(card); // 0..11 — всегда меньше 100
  }
  if (card.suit === ledSuit) {
    return 100 + (NORMAL_RANK_STRENGTH[card.rank] ?? 3);
  }
  // Не козырь и не масть взятки — вне игры (проигрывающая карта).
  return 1000;
}

/**
 * Определить победителя взятки.
 * @param plays карты, сыгранные в взятке (в любом порядке), первая — ведущая масть.
 * @returns id карты-победителя.
 */
export function winnerOfTrick(plays: { card: Card; player: number }[], ledSuit: Card['suit']): string {
  let best = plays[0]!;
  for (const p of plays) {
    const s = trickCardStrength(p.card, ledSuit);
    const bs = trickCardStrength(best.card, ledSuit);
    if (s < bs) best = p;
  }
  return best.card.id;
}
