import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../src/engine/config.js';
import { scoreDeal } from '../src/engine/scoring.js';

describe('scoreDeal', () => {
  it('конфиг по умолчанию: черпак ≤30, штрафы 2 и 4', () => {
    expect(DEFAULT_CONFIG.penaltyPair).toBe(2);
    expect(DEFAULT_CONFIG.penaltyCherkak).toBe(4);
    expect(DEFAULT_CONFIG.cherkakMaxLoserPoints).toBe(30);
  });

  it('61:59 → победа team 0, «пара», штраф 2', () => {
    const r = scoreDeal([61, 59], DEFAULT_CONFIG);
    expect(r.teamPoints).toEqual([61, 59]);
    expect(r.winner).toBe(0);
    expect(r.penalty).toBe(2);
    expect(r.catchTriggered).toBe(false);
  });

  it('120:59 → «пара», штраф 2', () => {
    const r = scoreDeal([120, 59], DEFAULT_CONFIG);
    expect(r.winner).toBe(0);
    expect(r.penalty).toBe(2);
  });

  it('89:58 → «пара», штраф 2', () => {
    const r = scoreDeal([89, 58], DEFAULT_CONFIG);
    expect(r.winner).toBe(0);
    expect(r.penalty).toBe(2);
  });

  it('59:31 → симметрично: победа team 1, «пара», штраф 2', () => {
    const r = scoreDeal([59, 61], DEFAULT_CONFIG);
    expect(r.winner).toBe(1);
    expect(r.penalty).toBe(2);
    expect(r.catchTriggered).toBe(false);
  });

  it('61:30 → граница «черпака»: проигравшая 30, штраф 4', () => {
    const r = scoreDeal([61, 30], DEFAULT_CONFIG);
    expect(r.winner).toBe(0);
    expect(r.penalty).toBe(4);
    expect(r.catchTriggered).toBe(false);
  });

  it('120:0 → «черпак», штраф 4', () => {
    const r = scoreDeal([120, 0], DEFAULT_CONFIG);
    expect(r.winner).toBe(0);
    expect(r.penalty).toBe(4);
  });

  it('90:30 → «черпак», штраф 4', () => {
    const r = scoreDeal([90, 30], DEFAULT_CONFIG);
    expect(r.winner).toBe(0);
    expect(r.penalty).toBe(4);
  });

  it('30:61 → симметрично: победа team 1, «черпак», штраф 4', () => {
    const r = scoreDeal([30, 61], DEFAULT_CONFIG);
    expect(r.winner).toBe(1);
    expect(r.penalty).toBe(4);
  });

  it('60:60 → ничья: winner null, штраф 0', () => {
    const r = scoreDeal([60, 60], DEFAULT_CONFIG);
    expect(r.teamPoints).toEqual([60, 60]);
    expect(r.winner).toBeNull();
    expect(r.penalty).toBe(0);
    expect(r.catchTriggered).toBe(false);
  });

  it('возвращает исходный массив teamPoints без изменений', () => {
    const pts: [number, number] = [70, 50];
    const r = scoreDeal(pts, DEFAULT_CONFIG);
    expect(r.teamPoints).toBe(pts);
  });

  it('учитывает кастомный config (порог черпака и размеры штрафов)', () => {
    const cfg = { ...DEFAULT_CONFIG, cherkakMaxLoserPoints: 20, penaltyPair: 3, penaltyCherkak: 5 };
    const pair = scoreDeal([100, 25], cfg); // проигравшая 25 > 20 → пара
    expect(pair.penalty).toBe(3);
    const cherkak = scoreDeal([100, 20], cfg); // проигравшая 20 ≤ 20 → черпак
    expect(cherkak.penalty).toBe(5);
  });
});
