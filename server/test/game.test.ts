import { describe, expect, it, vi } from 'vitest';
import { Game } from '../src/engine/game.js';
import { makeCard } from '../src/engine/cards.js';
import type { Card } from '../src/engine/cards.js';

/** Собрать игру и рассадить 4 игроков (места 0..3 по порядку). */
function gameWithPlayers(config?: ConstructorParameters<typeof Game>[0]): Game {
  const g = new Game(config);
  for (const nick of ['Аня', 'Борис', 'Вика', 'Глеб']) {
    expect(g.join(nick)).not.toBeNull();
  }
  return g;
}

/**
 * Подписать руки и параметры текущей раздачи для детерминированного сценария.
 * hands — по одной руке на место (0..3); состав рук задаёт тест под свой сценарий.
 * firstDeal=false — чтобы не срабатывала принудительная ♦A в первой взятке.
 */
function craftEndgame(
  g: Game,
  hands: Card[][],
  scores: [number, number],
  tricksTaken: [number, number] = [0, 0],
): void {
  const deal = g.state.deal!;
  deal.hands = hands;
  deal.teamPoints = [scores[0], scores[1]];
  deal.tricksTaken = [tricksTaken[0], tricksTaken[1]];
  deal.currentTrick = [];
  deal.ledSuit = null;
  deal.turnSeat = 0;
  deal.firstDeal = false;
  deal.catchInfo = null;
}

/** Карты по id, например c('As', '6h'). */
function c(...ids: string[]): Card[] {
  return ids.map((id) => {
    const rank = id.slice(0, id.length - 1) as Card['rank'];
    const suitChar = id[id.length - 1];
    const suit =
      suitChar === 'c' ? 'clubs'
      : suitChar === 's' ? 'spades'
      : suitChar === 'h' ? 'hearts'
      : 'diamonds';
    return makeCard(rank, suit);
  });
}

describe('Game: подключение игроков', () => {
  it('новая игра: фаза waiting, раздачи нет', () => {
    const g = new Game();
    expect(g.state.phase).toBe('waiting');
    expect(g.state.deal).toBeNull();
  });

  it('4 игрока занимают места 0..3, команды 0+2 vs 1+3', () => {
    const g = new Game();
    expect(g.join('Аня')).toBe(0);
    expect(g.join('Борис')).toBe(1);
    expect(g.join('Вика')).toBe(2);
    expect(g.join('Глеб')).toBe(3);
    expect(g.players.map((p) => p?.nickname)).toEqual(['Аня', 'Борис', 'Вика', 'Глеб']);
    expect(g.players.map((p) => p?.team)).toEqual([0, 1, 0, 1]);
  });

  it('полная комната автоматически начинает раздачу', () => {
    const g = gameWithPlayers();
    expect(g.state.phase).toBe('playing');
    const deal = g.state.deal!;
    expect(deal.hands).toHaveLength(4);
    for (const hand of deal.hands) expect(hand).toHaveLength(6);
    const allIds = deal.hands.flat().map((card) => card.id);
    expect(new Set(allIds).size).toBe(24); // все 24 карты разданы, без дублей
    expect(deal.firstDeal).toBe(true);
  });

  it('пятый игрок не получает место', () => {
    const g = gameWithPlayers();
    expect(g.join('Пятый')).toBeNull();
  });

  it('leave до начала игры освобождает место', () => {
    const g = new Game();
    g.join('Аня');
    g.join('Борис');
    g.leave(0);
    expect(g.players[0]).toBeNull();
    expect(g.join('Вика')).toBe(0); // место освобождено и переиспользовано
  });

  it('leave во время игры помечает offline, но место остаётся', () => {
    const g = gameWithPlayers();
    g.leave(1);
    expect(g.players[1]).not.toBeNull();
    expect(g.players[1]!.connected).toBe(false);
  });

  it('reconnect возвращает offline-игрока на то же место', () => {
    const g = gameWithPlayers();
    g.leave(1);
    expect(g.reconnect(1)).toBe(true);
    expect(g.players[1]!.connected).toBe(true);
    expect(g.players[1]!.nickname).toBe('Борис');
    expect(g.reconnect(1)).toBe(false); // уже connected — повтор не нужен
  });

  it('reconnect отклоняется для пустого места и бота', () => {
    const g = new Game();
    expect(g.reconnect(0)).toBe(false); // места нет
    g.join('Бот 1', { isBot: true });
    expect(g.reconnect(0)).toBe(false); // бот уже connected; ботов не переподключаем
  });

  it('событие playerJoined эмитится при подключении', () => {
    const g = new Game();
    g.join('Аня');
    const events = g.drainEvents();
    expect(events).toContainEqual({ type: 'playerJoined', seat: 0, nickname: 'Аня' });
    expect(g.drainEvents()).toHaveLength(0); // drain очищает очередь
  });
});

describe('Game: валидация ходов', () => {
  it('ход до начала раздачи отклоняется', () => {
    const g = new Game();
    g.join('Аня');
    expect(g.playCard(0, 'Ad')).toBe(false);
  });

  it('ход не своего игрока отклоняется', () => {
    const g = gameWithPlayers();
    craftEndgame(g, [c('As'), c('Kh'), c('Qd'), c('10d')], [30, 20]);
    expect(g.playCard(2, 'Kd')).toBe(false);
  });

  it('карты нет в руке — ход отклоняется', () => {
    const g = gameWithPlayers();
    craftEndgame(g, [c('As'), c('Kh'), c('Qd'), c('10d')], [30, 20]);
    expect(g.playCard(0, 'Qh')).toBe(false);
  });

  it('обязан отыграться в масть: чужая масть отклоняется, своя проходит', () => {
    const g = gameWithPlayers();
    // У Бориса есть 6♠ — ходить Kh нельзя, 6s можно.
    craftEndgame(g, [c('As'), c('Kh', '6s'), c('Qd'), c('10d')], [30, 20]);
    expect(g.playCard(0, 'As')).toBe(true);
    const deal = g.state.deal!;
    expect(deal.ledSuit).toBe('spades');
    expect(deal.turnSeat).toBe(1);
    expect(g.playCard(1, 'Kh')).toBe(false);
    expect(g.playCard(1, '6s')).toBe(true);
    expect(g.state.deal!.hands[1]!.map((card) => card.id)).toEqual(['Kh']);
  });

  it('при отвале (масти нет) можно ходить любой картой', () => {
    const g = gameWithPlayers();
    // У Бориса нет пік — Kh легальна (mustTrumpWhenVoid=false).
    craftEndgame(g, [c('As'), c('Kh'), c('Qd'), c('10d')], [52, 5]);
    expect(g.playCard(0, 'As')).toBe(true);
    expect(g.playCard(1, 'Kh')).toBe(true);
  });

  it('первая раздача матча: ведущий обязан сыграть ♦A', () => {
    const g = gameWithPlayers();
    const deal = g.state.deal!;
    expect(deal.firstDeal).toBe(true);
    // Ведущий — владелец ♦A. Сохраняем место до ходов: deal мутируется на месте.
    const leader = deal.turnSeat;
    expect(deal.hands[leader]!.some((card) => card.id === 'Ad')).toBe(true);
    // Любая другая карта отклоняется.
    const other = deal.hands[leader]!.find((card) => card.id !== 'Ad')!;
    expect(g.playCard(leader, other.id)).toBe(false);
    expect(g.playCard(leader, 'Ad')).toBe(true);
    expect(g.state.deal!.ledSuit).toBe('diamonds');
    expect(g.state.deal!.turnSeat).toBe((leader + 1) % 4);
  });
});

describe('Game: завершение раздачи', () => {
  it('после 6-го трюка раздача завершена, «пара» — проигравшей команде 31–59 очков', () => {
    const g = gameWithPlayers();
    g.drainEvents();
    craftEndgame(g, [c('As'), c('Kh'), c('Qd'), c('10d')], [30, 35], [3, 2]);

    // Финальный трюк: As ведёт, но забирает козырь Q♦ (Вика, место 2).
    // Все очки взятки (11+4+3+10 = 28) достаются команде победителя.
    expect(g.playCard(0, 'As')).toBe(true);
    expect(g.playCard(1, 'Kh')).toBe(true);
    expect(g.playCard(2, 'Qd')).toBe(true);
    expect(g.playCard(3, '10d')).toBe(true);

    // Команда 0: 30 + 28 = 58; команда 1: 35 (проигравшая 31–59 → пара).
    expect(g.state.phase).toBe('dealEnd');
    expect(g.state.deal!.tricksTaken).toEqual([4, 2]);
    expect(g.state.deal!.teamPoints).toEqual([58, 35]);
    expect(g.state.lastResult).toEqual({
      teamPoints: [58, 35],
      winner: 0,
      penalty: 2,
      catchTriggered: false,
    });
    expect(g.state.penalties).toEqual([0, 2]);

    const events = g.drainEvents();
    expect(events).toContainEqual({
      type: 'trickEnd',
      winnerSeat: 2,
      team: 0,
      points: 28,
      cards: expect.any(Array),
    });
    expect(events.some((e) => e.type === 'dealEnd')).toBe(true);
  });

  it('проигравшая команда с ≤30 очками получает «черпак» (штраф 4)', () => {
    const g = gameWithPlayers();
    craftEndgame(g, [c('As'), c('Kh'), c('Qd'), c('10d')], [52, 5], [3, 2]);

    expect(g.playCard(0, 'As')).toBe(true);
    expect(g.playCard(1, 'Kh')).toBe(true);
    expect(g.playCard(2, 'Qd')).toBe(true);
    expect(g.playCard(3, '10d')).toBe(true);

    // Команда 0: 52 + 28 = 80 ≥ 61; команда 1: 5 + 22 = 27 ≤ 30 → черпак.
    expect(g.state.lastResult!.penalty).toBe(4);
    expect(g.state.penalties).toEqual([0, 4]);
  });
});

describe('Game: черпак — 6♣ ловит Q♣', () => {
  it('6♣ opposing команды ловит Q♣: раздача прервана, штраф 4 команде владельца Q♣', () => {
    const g = gameWithPlayers();
    g.drainEvents();
    // Q♣ у места 0 (команда 0), 6♣ у места 1 (команда 1).
    craftEndgame(
      g,
      [c('Qc', '7h'), c('6c', '8h'), c('9h', '10h'), c('Jh', 'Kd')],
      [40, 40],
    );

    expect(g.playCard(0, 'Qc')).toBe(true); // Q♣ ведёт взятку
    expect(g.playCard(1, '6c')).toBe(true); // 6♣ кладётся поверх → черпак

    // Раздача завершается сразу: взятка недоконана, очки не начисляются.
    expect(g.state.phase).toBe('dealEnd');
    expect(g.state.deal!.catchInfo).toEqual({ catcherSeat: 1, queenSeat: 0 });
    expect(g.state.lastResult).toEqual({
      teamPoints: [0, 0],
      winner: null,
      penalty: 4,
      catchTriggered: true,
    });
    // Штраф получает команда, которой принадлежит Q♣ (команда 0).
    expect(g.state.penalties).toEqual([4, 0]);

    const events = g.drainEvents();
    expect(events).toContainEqual({
      type: 'catch',
      catcherSeat: 1,
      queenSeat: 0,
      penaltyTeam: 0,
    });
    expect(events.some((e) => e.type === 'dealEnd')).toBe(true);
  });

  it('6♣ той же команды, что и Q♣, черпак не запускает', () => {
    const g = gameWithPlayers();
    g.drainEvents();
    // Q♣ у места 0 (команда 0), 6♣ у места 2 (команда 0 — партнёр).
    craftEndgame(
      g,
      [c('Qc', '7h'), c('8h', '9h'), c('6c', '10h'), c('Jh', 'Kd')],
      [40, 40],
    );

    expect(g.playCard(0, 'Qc')).toBe(true);
    expect(g.playCard(1, '8h')).toBe(true); // без козырей — ходит любой картой
    expect(g.playCard(2, '6c')).toBe(true); // 6♣ партнёра — черпака нет

    expect(g.state.phase).toBe('playing');
    expect(g.state.deal!.catchInfo).toBeNull();
    expect(g.state.penalties).toEqual([0, 0]);

    const events = g.drainEvents();
    expect(events.some((e) => e.type === 'catch')).toBe(false);
  });

  it('6♣, сыгранная ДО Q♣ в той же взятке, черпак не запускает', () => {
    const g = gameWithPlayers();
    g.drainEvents();
    // 6♣ у места 1 (команда 1), Q♣ у места 2 (команда 0) — но Q♣ ещё не на столе.
    // У места 1 нет черв — 6♣ легальна (mustTrumpWhenVoid=false).
    craftEndgame(
      g,
      [c('7h', '8h'), c('6c', 'Kd'), c('Qc', '10h'), c('Jh', 'As')],
      [40, 40],
    );

    expect(g.playCard(0, '7h')).toBe(true); // ведём не козырем
    expect(g.playCard(1, '6c')).toBe(true); // 6♣ раньше Q♣ — черпака нет

    expect(g.state.phase).toBe('playing');
    expect(g.state.deal!.catchInfo).toBeNull();

    const events = g.drainEvents();
    expect(events.some((e) => e.type === 'catch')).toBe(false);
  });
});

describe('Game: боты и легальные карты (legalCards)', () => {
  it('обычный игрок имеет isBot=false, бот — true', () => {
    const g = new Game();
    g.join('Аня');
    g.join('Бот 1', { isBot: true });
    expect(g.players[0]!.isBot).toBe(false);
    expect(g.players[1]!.isBot).toBe(true);
  });

  it('боты занимают места и матч стартует при 4 заполненных местах', () => {
    const g = new Game();
    g.join('Аня');
    g.join('Бот 1', { isBot: true });
    g.join('Вика');
    g.join('Бот 2', { isBot: true });
    expect(g.state.phase).toBe('playing');
    expect(g.players.filter((p) => p?.isBot === true)).toHaveLength(2);
    expect(g.players.filter((p) => p?.isBot === false)).toHaveLength(2);
  });

  it('не свой ход или игра не началась — пустой массив', () => {
    const g = new Game();
    g.join('Аня');
    expect(g.legalCards(0)).toEqual([]); // фазы playing нет

    const g2 = gameWithPlayers();
    craftEndgame(g2, [c('As'), c('Kh'), c('Qd'), c('10d')], [30, 20]);
    expect(g2.legalCards(1)).toEqual([]); // ход у места 0
  });

  it('при ведения взятки легальны все карты руки', () => {
    const g = gameWithPlayers();
    craftEndgame(g, [c('As', '6h'), c('Kh'), c('Qd'), c('10d')], [30, 20]);
    expect(g.legalCards(0).map((card) => card.id)).toEqual(['As', '6h']);
  });

  it('отыгрывание в масть: возвращаются только карты ведущей масти', () => {
    const g = gameWithPlayers();
    craftEndgame(g, [c('As'), c('Kh', '6s'), c('Qd'), c('10d')], [30, 20]);
    expect(g.playCard(0, 'As')).toBe(true);
    // У Бориса есть 6♠ — ходить можно только ею.
    expect(g.legalCards(1).map((card) => card.id)).toEqual(['6s']);
  });

  it('при отвале (масти нет) легальны любые карты руки', () => {
    const g = gameWithPlayers();
    craftEndgame(g, [c('As'), c('Kh', '6h'), c('Qd'), c('10d')], [30, 20]);
    expect(g.playCard(0, 'As')).toBe(true);
    expect(g.legalCards(1).map((card) => card.id)).toEqual(['Kh', '6h']);
  });

  it('первая взятка первой раздачи: легальна только ♦A', () => {
    const g = gameWithPlayers();
    const deal = g.state.deal!;
    expect(deal.firstDeal).toBe(true);
    const leader = deal.turnSeat;
    expect(g.legalCards(leader).map((card) => card.id)).toEqual(['Ad']);
  });

  it('инвариант бота: каждая карта из legalCards принимается playCard', () => {
    const hands = [c('As', '6h'), c('Kh', '6s'), c('Qd', '6d'), c('10d', '6c')];
    const g = gameWithPlayers();
    craftEndgame(g, hands, [30, 20]);
    const legal = g.legalCards(0);
    expect(legal.length).toBeGreaterThan(0);
    for (const card of legal) {
      const g2 = gameWithPlayers();
      craftEndgame(g2, hands, [30, 20]);
      expect(g2.playCard(0, card.id)).toBe(true);
    }
  });
});
