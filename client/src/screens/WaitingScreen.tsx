/**
 * Экран ожидания: 4 места, счётчик игроков, команды.
 * Места 0+2 — команда 0, 1+3 — команда 1 (партнёры сидят напротив).
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ConnectionStatus } from '../socket';
import type { ClientState, JoinedPayload } from '../state';
import { TableBackground } from '../components/TableBackground';

interface WaitingScreenProps {
  state: ClientState;
  joined: JoinedPayload;
  status: ConnectionStatus;
  onLeave: () => void;
  /** Добавить компьютерного бота на свободное место. */
  onAddBot: () => void;
}

export const TEAM_NAMES = ['Команда 1', 'Команда 2'] as const;
export const TEAM_COLORS = ['#2563eb', '#d97706'] as const;

export function WaitingScreen({ state, joined, status, onLeave, onAddBot }: WaitingScreenProps) {
  const filled = state.players.filter((p) => p !== null).length;

  // Моё место — снизу; партнёр — сверху; следующий ходящий — слева.
  const mySeat = joined.seat;
  const order: { slot: Slot; seat: number }[] = [
    { slot: 'bottom', seat: mySeat },
    { slot: 'left', seat: (mySeat + 1) % 4 },
    { slot: 'top', seat: (mySeat + 2) % 4 },
    { slot: 'right', seat: (mySeat + 3) % 4 },
  ];

  return (
    <TableBackground>
      <View style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.title}>Ждём игроков ({filled}/4)</Text>
          <Text style={styles.status}>
            {status === 'connected' ? '● Соединение установлено' : `● ${statusLabel(status)}`}
          </Text>
        </View>

        <View style={styles.table}>
          {order.map(({ slot, seat }) => (
            <SeatSlot
              key={slot}
              slot={slot}
              seat={seat}
              nickname={state.players[seat]?.nickname ?? null}
              team={state.players[seat]?.team ?? null}
              connected={state.players[seat]?.connected ?? false}
              isBot={state.players[seat]?.isBot ?? false}
              isMe={seat === mySeat}
            />
          ))}
          <View style={styles.tableCenter}>
            <Text style={styles.tableCenterText}>🐐</Text>
          </View>
        </View>

        <View style={styles.footer}>
          <Text style={styles.hint}>
            Места 1-й и 3-й — одна команда, 2-й и 4-й — другая (партнёры напротив).{'\n'}
            Когда все четыре места займут игрокам, раздача начнётся автоматически.
          </Text>
          {filled < 4 && status === 'connected' && (
            <Pressable style={styles.botButton} onPress={onAddBot}>
              <Text style={styles.botText}>🤖 Добавить бота</Text>
            </Pressable>
          )}
          <Pressable style={styles.leaveButton} onPress={onLeave}>
            <Text style={styles.leaveText}>Выйти</Text>
          </Pressable>
        </View>
      </View>
    </TableBackground>
  );
}

type Slot = 'top' | 'bottom' | 'left' | 'right';

interface SeatSlotProps {
  slot: Slot;
  seat: number;
  nickname: string | null;
  team: 0 | 1 | null;
  connected: boolean;
  isBot: boolean;
  isMe: boolean;
}

function SeatSlot({ slot, seat, nickname, team, connected, isBot, isMe }: SeatSlotProps) {
  const filled = nickname !== null;
  return (
    <View
      style={[
        styles.seat,
        styles[slot],
        filled ? styles.seatFilled : styles.seatEmpty,
        isMe && styles.seatMe,
      ]}
    >
      <Text style={styles.seatNumber} numberOfLines={1}>
        Место {seat + 1}
        {isMe ? ' · вы' : ''}
      </Text>
      {filled ? (
        <>
          <Text style={styles.seatNick} numberOfLines={1}>
            {isBot ? '🤖 ' : ''}{nickname} {connected ? '' : '⚠'}
          </Text>
          {team !== null && (
            <Text style={[styles.seatTeam, { color: TEAM_COLORS[team] }]}>
              {TEAM_NAMES[team]}
            </Text>
          )}
        </>
      ) : (
        <Text style={styles.seatEmptyText}>свободно</Text>
      )}
    </View>
  );
}

export function statusLabel(status: ConnectionStatus): string {
  switch (status) {
    case 'connecting':
      return 'Подключение…';
    case 'reconnecting':
      return 'Переподключение…';
    case 'disconnected':
      return 'Отключено';
    case 'idle':
      return 'Не подключено';
    case 'connected':
      return 'Соединение';
  }
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
    padding: 16,
  },
  header: {
    alignItems: 'center',
    marginTop: 24,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#fdfdf5',
  },
  status: {
    marginTop: 6,
    fontSize: 12,
    color: '#bbf7d0',
  },
  table: {
    flex: 1,
    marginVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tableCenter: {
    position: 'absolute',
    alignSelf: 'center',
  },
  tableCenterText: {
    fontSize: 40,
    opacity: 0.5,
  },
  seat: {
    position: 'absolute',
    width: 140,
    minHeight: 74,
    borderRadius: 12,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatFilled: {
    backgroundColor: '#fdfdf5',
  },
  seatEmpty: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: '#4d7c5f',
    borderStyle: 'dashed',
  },
  seatMe: {
    borderColor: '#facc15',
    borderWidth: 2,
  },
  bottom: {
    bottom: 8,
    alignSelf: 'center',
  },
  top: {
    top: 8,
    alignSelf: 'center',
  },
  left: {
    left: 0,
    top: '50%',
    marginTop: -37,
  },
  right: {
    right: 0,
    top: '50%',
    marginTop: -37,
  },
  seatNumber: {
    fontSize: 11,
    color: '#57534e',
    fontWeight: '600',
  },
  seatEmptyText: {
    fontSize: 12,
    color: '#86efac',
    fontStyle: 'italic',
    marginTop: 4,
  },
  seatNick: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1c1917',
    marginTop: 2,
  },
  seatTeam: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  footer: {
    alignItems: 'center',
  },
  hint: {
    fontSize: 12,
    color: '#d9f99d',
    textAlign: 'center',
    lineHeight: 17,
  },
  botButton: {
    marginTop: 12,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#facc15',
  },
  botText: {
    color: '#1c1917',
    fontSize: 14,
    fontWeight: '700',
  },
  leaveButton: {
    marginTop: 16,
    paddingHorizontal: 28,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#fdfdf5',
  },
  leaveText: {
    color: '#fdfdf5',
    fontSize: 14,
    fontWeight: '600',
  },
});
