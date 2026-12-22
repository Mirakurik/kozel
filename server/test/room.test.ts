import { describe, expect, it } from 'vitest';
import type { Server, Socket } from 'socket.io';
import { Room } from '../src/room.js';
import { diag } from '../src/diag.js';

/**
 * Тесты Room.clearRoom (этап 5, Шаг 2 — админ-очистка комнаты).
 *
 * Комната обёрнута в фейковые io/сокеты (без сети): Room использует от
 * сокета только on/emit/emit-данные, от io — sockets.sockets и emit.
 * Это позволяет детерминированно проверить очистку: удаление ботов и
 * призраков, пересадку живых игроков, пересборку привязок сокетов.
 */

/** Записи, отправленные сокетом/широковещательно. */
interface Emitted {
  ev: string;
  payload: unknown;
}

/** Фейковый socket.io-сокет: копит обработчики и исходящие. */
interface FakeSocket {
  id: string;
  handlers: Map<string, (payload?: unknown) => void>;
  emitted: Emitted[];
  on(ev: string, cb: (payload?: unknown) => void): void;
  emit(ev: string, payload?: unknown): void;
  disconnect(): void;
  /** Вызвать обработчик события (имитация входящего события от клиента). */
  recv(ev: string, payload?: unknown): void;
  /** Последнее отправленное событие с данным именем. */
  last(ev: string): Emitted | undefined;
}

/** Фейковый io: Map сокетов + широковещательный emit. */
function makeRoom(): {
  room: Room;
  sockets: Map<string, FakeSocket>;
  broadcasts: Emitted[];
  connect(id: string): FakeSocket;
} {
  const sockets = new Map<string, FakeSocket>();
  const broadcasts: Emitted[] = [];
  const io = {
    sockets: { sockets },
    emit: (ev: string, payload: unknown) => broadcasts.push({ ev, payload }),
  };
  const room = new Room(io as unknown as Server);

  const connect = (id: string): FakeSocket => {
    const handlers = new Map<string, (payload?: unknown) => void>();
    const emitted: Emitted[] = [];
    const s: FakeSocket = {
      id,
      handlers,
      emitted,
      on: (ev, cb) => handlers.set(ev, cb),
      emit: (ev, payload) => emitted.push({ ev, payload }),
      disconnect: () => {
        sockets.delete(id);
        handlers.get('disconnect')?.();
      },
      recv: (ev, payload) => handlers.get(ev)?.(payload),
      last: (ev) => {
        for (let i = emitted.length - 1; i >= 0; i--) {
          if (emitted[i]!.ev === ev) return emitted[i];
        }
        return undefined;
      },
    };
    sockets.set(id, s);
    room.handleConnection(s as unknown as Socket);
    return s;
  };

  return { room, sockets, broadcasts, connect };
}

/** Последнее состояние, полученное сокетом (sync шлёт 'state' каждому). */
function lastState(s: FakeSocket): {
  phase: string;
  players: ({ nickname: string; isBot: boolean; connected: boolean } | null)[];
} {
  const state = s.last('state')?.payload as {
    phase: string;
    players: ({ nickname: string; isBot: boolean; connected: boolean } | null)[];
  };
  return state;
}

describe('Room.clearRoom: админ-очистка комнаты', () => {
  it('пустая комната: идемпотентно, ничего не меняет', () => {
    const { room } = makeRoom();
    expect(room.clearRoom()).toEqual({ removed: 0, kept: 0 });
    expect(room.clearRoom()).toEqual({ removed: 0, kept: 0 });
  });

  it('удаляет ботов, оставляет живого игрока, сбрасывает в waiting', () => {
    const { room, connect } = makeRoom();
    const a = connect('sa');
    a.recv('join', { nickname: 'Аня' });
    // Три бота → полная комната → матч автостартует.
    a.recv('addBot');
    a.recv('addBot');
    a.recv('addBot');
    expect(lastState(a).phase).toBe('playing');

    const clearsBefore = diag.clears;
    const result = room.clearRoom();

    expect(result).toEqual({ removed: 3, kept: 1 });
    expect(diag.clears).toBe(clearsBefore + 1);
    const state = lastState(a);
    expect(state.phase).toBe('waiting');
    expect(state.players.filter((p) => p !== null)).toHaveLength(1);
    expect(state.players[0]?.nickname).toBe('Аня');
    expect(state.players[0]?.isBot).toBe(false);
  });

  it('удаляет призраков (дисконнект во время матча), пересаживает живых', () => {
    const { room, connect } = makeRoom();
    const a = connect('sa');
    const b = connect('sb');
    a.recv('join', { nickname: 'Аня' });
    b.recv('join', { nickname: 'Борис' });
    a.recv('addBot');
    a.recv('addBot'); // 4 места → playing
    expect(lastState(a).phase).toBe('playing');

    // Борис отключается: во время матча место остаётся (connected=false) — призрак.
    b.disconnect();
    expect(lastState(a).players[1]?.connected).toBe(false);

    const result = room.clearRoom();
    expect(result).toEqual({ removed: 3, kept: 1 }); // 2 бота + призрак
    const state = lastState(a);
    expect(state.phase).toBe('waiting');
    expect(state.players[0]?.nickname).toBe('Аня');
    expect(state.players.slice(1).every((p) => p === null)).toBe(true);
  });

  it('привязки сокетов пересобраны: новый игрок может занять свободное место', () => {
    const { room, connect } = makeRoom();
    const a = connect('sa');
    a.recv('join', { nickname: 'Аня' });
    a.recv('addBot');
    a.recv('addBot');
    a.recv('addBot'); // playing
    room.clearRoom();

    // Главная боль прода: «Все места заняты» остаточными ботами.
    // После очистки новый игрок занимает место без ошибок.
    const c = connect('sc');
    c.recv('join', { nickname: 'Вика' });
    const joined = c.last('joined')?.payload as { seat: number } | undefined;
    expect(joined?.seat).toBe(1); // Аня на месте 0, Вика — первое свободное
    expect(c.last('error')).toBeUndefined();
  });

  it('живой игрок после очистки остаётся привязан к своему сокету (addBot проходит)', () => {
    const { room, connect } = makeRoom();
    const a = connect('sa');
    a.recv('join', { nickname: 'Аня' });
    a.recv('addBot');
    a.recv('addBot');
    a.recv('addBot');
    room.clearRoom();

    // seatBySocket пересобран: обработчик addBot находит место по сокету.
    a.recv('addBot');
    expect(a.last('error')).toBeUndefined();
    expect(lastState(a).players.filter((p) => p?.isBot === true)).toHaveLength(1);
  });

  it('идемпотентен: повторная очистка ничего не меняет', () => {
    const { room, connect } = makeRoom();
    const a = connect('sa');
    a.recv('join', { nickname: 'Аня' });
    a.recv('addBot');
    a.recv('addBot');
    a.recv('addBot');

    expect(room.clearRoom()).toEqual({ removed: 3, kept: 1 });
    const afterFirst = lastState(a);
    expect(room.clearRoom()).toEqual({ removed: 0, kept: 1 });
    const afterSecond = lastState(a);
    expect(afterSecond.phase).toBe(afterFirst.phase);
    expect(afterSecond.players).toEqual(afterFirst.players);
  });

  it('4 живых игрока: новый матч автостартует (инвариант движка)', () => {
    const { room, connect } = makeRoom();
    const sockets = ['s0', 's1', 's2', 's3'].map((id) => connect(id));
    const nicks = ['Аня', 'Борис', 'Вика', 'Глеб'];
    sockets.forEach((s, i) => s.recv('join', { nickname: nicks[i] }));
    expect(lastState(sockets[0]!).phase).toBe('playing');

    const result = room.clearRoom();
    expect(result).toEqual({ removed: 0, kept: 4 });
    const state = lastState(sockets[0]!);
    // Полная комната из живых игроков → движок стартует новый матч.
    expect(state.phase).toBe('playing');
    expect(state.players.map((p) => p?.nickname)).toEqual(nicks);
  });
});
