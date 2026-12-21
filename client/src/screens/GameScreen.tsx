/**
 * Игровой экран:
 * - шапка: статус соединения, номер раздачи, метка дилера, счёт (штрафы,
 *   очки и трюки команд);
 * - три соперника (верх — партнёр, лево — следующий ходящий, право);
 * - взятка в центре (карты в порядке хода) + «Ходит: nickname»;
 * - своя рука внизу: тап по карте = playCard, нелегальные приглушены;
 * - модалки dealEnd («Следующая раздача») и gameOver («Новый матч»).
 */
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CardView } from '../components/Card';
import { isLegalPlay } from '../rules';
import type { ConnectionStatus } from '../socket';
import { sortCards, type Card, type ClientState, type JoinedPayload } from '../state';
import { TEAM_COLORS, TEAM_NAMES, statusLabel } from './WaitingScreen';

interface GameScreenProps {
  state: ClientState;
  joined: JoinedPayload;
  status: ConnectionStatus;
  onPlayCard: (cardId: string) => void;
  onNextDeal: () => void;
  onRestart: () => void;
  onLeave: () => void;
}

export function GameScreen({
  state,
  joined,
  status,
  onPlayCard,
  onNextDeal,
  onRestart,
  onLeave,
}: GameScreenProps) {
  const deal = state.deal;
  const mySeat = joined.seat;
  const myTurn = deal !== null && deal.turnSeat === mySeat && state.phase === 'playing';
  const hand: Card[] = deal?.hand !== null && deal?.hand !== undefined ? deal.hand : [];

  // Места вокруг стола: низ — я, лево — следующий ходящий,
  // верх — партнёр (напротив), право — предыдущий.
  const leftSeat = (mySeat + 1) % 4;
  const topSeat = (mySeat + 2) % 4;
  const rightSeat = (mySeat + 3) % 4;

  const turnNickname =
    deal && state.players[deal.turnSeat] ? state.players[deal.turnSeat]!.nickname : '—';

  return (
    <View style={styles.root}>
      {/* ------------------------------------------------------------ шапка --- */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Text style={styles.status} numberOfLines={1}>
            {status === 'connected' ? '● онлайн' : `● ${statusLabel(status)}`}
          </Text>
          {deal !== null && (
            <Text style={styles.dealInfo} numberOfLines={1}>
              Раздача {deal.dealNumber} · Дилер:{' '}
              {state.players[deal.dealerSeat]?.nickname ?? `Место ${deal.dealerSeat + 1}`}
            </Text>
          )}
          <Pressable style={styles.leaveButton} onPress={onLeave}>
            <Text style={styles.leaveText}>Выйти</Text>
          </Pressable>
        </View>
        <View style={styles.scoreRow}>
          {TEAM_NAMES.map((name, team) => (
            <Text key={name} style={[styles.score, { color: TEAM_COLORS[team] }]}>
              {name}: штраф {state.penalties[team]}
              {deal !== null &&
                ` · очки ${deal.teamPoints[team]} · трюки ${deal.tricksTaken[team]}`}
            </Text>
          ))}
        </View>
      </View>

      {/* --------------------------------------------------------- соперники --- */}
      <OpponentBox
        style={styles.seatTop}
        state={state}
        seat={topSeat}
        isTurn={deal !== null && deal.turnSeat === topSeat}
      />
      <OpponentBox
        style={styles.seatLeft}
        state={state}
        seat={leftSeat}
        isTurn={deal !== null && deal.turnSeat === leftSeat}
      />
      <OpponentBox
        style={styles.seatRight}
        state={state}
        seat={rightSeat}
        isTurn={deal !== null && deal.turnSeat === rightSeat}
      />

      {/* ----------------------------------------------------------- центр --- */}
      <View style={styles.center}>
        <Text style={styles.turnLabel} numberOfLines={1}>
          {state.phase === 'playing' ? `Ходит: ${turnNickname}` : 'Раздача завершена'}
        </Text>
        <View style={styles.trick}>
          {(deal?.currentTrick ?? []).map(({ card, player }) => (
            <View key={`${player}-${card.id}`} style={styles.trickCard}>
              <CardView card={card} small />
              <Text style={styles.trickPlayer} numberOfLines={1}>
                {state.players[player]?.nickname ?? `Место ${player + 1}`}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {/* ------------------------------------------------------- моя рука --- */}
      <View style={styles.myArea}>
        <Text style={styles.myLabel}>
          {myTurn ? 'Ваш ход — тапните по карте' : `Ваша рука (${hand.length})`}
          {deal !== null && deal.dealerSeat === mySeat ? ' · вы дилер' : ''}
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.hand}
        >
          {sortCards(hand).map((card) => {
            const legal = deal === null ? true : isLegalPlay(hand, card, deal.ledSuit);
            return (
              <CardView
                key={card.id}
                card={card}
                dimmed={!myTurn || !legal}
                onPress={() => onPlayCard(card.id)}
              />
            );
          })}
          {hand.length === 0 && <Text style={styles.handEmpty}>Карт нет</Text>}
        </ScrollView>
      </View>

      {/* ------------------------------------------------- модалка dealEnd --- */}
      {state.phase === 'dealEnd' && state.lastResult !== null && (
        <Modal transparent visible animationType="fade" onRequestClose={onNextDeal}>
          <View style={styles.overlay}>
            <View style={styles.modal}>
              <Text style={styles.modalTitle}>Итог раздачи {deal?.dealNumber}</Text>
              <Text style={styles.modalLine}>
                {TEAM_NAMES[0]}: {state.lastResult.teamPoints[0]} ·{' '}
                {TEAM_NAMES[1]}: {state.lastResult.teamPoints[1]}
              </Text>
              {state.lastResult.winner !== null ? (
                <Text style={styles.modalLine}>
                  Роздачу берёт{' '}
                  <Text style={{ color: TEAM_COLORS[state.lastResult.winner] }}>
                    {TEAM_NAMES[state.lastResult.winner]}
                  </Text>
                </Text>
              ) : (
                <Text style={styles.modalLine}>Ничья 60:60 — очки сбрасываются</Text>
              )}
              {state.lastResult.catchTriggered && (
                <Text style={styles.modalCatch}>🃏 Черпак!</Text>
              )}
              {state.lastResult.penalty > 0 && state.lastResult.winner !== null && (
                <Text style={styles.modalPenalty}>
                  Штраф +{state.lastResult.penalty} для{' '}
                  {TEAM_NAMES[state.lastResult.winner === 0 ? 1 : 0]}
                </Text>
              )}
              <Pressable style={styles.modalButton} onPress={onNextDeal}>
                <Text style={styles.modalButtonText}>Следующая раздача</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      )}

      {/* ------------------------------------------------ модалка gameOver --- */}
      {state.phase === 'gameOver' && (
        <Modal transparent visible animationType="fade">
          <View style={styles.overlay}>
            <View style={styles.modal}>
              <Text style={styles.goatEmoji}>🐐</Text>
              <Text style={styles.modalTitle}>
                {state.goatTeam !== null
                  ? `${TEAM_NAMES[state.goatTeam]} — козёл!`
                  : 'Игра окончена'}
              </Text>
              <Text style={styles.modalLine}>
                {TEAM_NAMES[0]}: {state.penalties[0]} · {TEAM_NAMES[1]}: {state.penalties[1]}
              </Text>
              <Pressable style={styles.modalButton} onPress={onRestart}>
                <Text style={styles.modalButtonText}>Новый матч</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

/** Место соперника: ник, количество карт, маркер хода и дилера. */
function OpponentBox({
  style,
  state,
  seat,
  isTurn,
}: {
  style: object;
  state: ClientState;
  seat: number;
  isTurn: boolean;
}) {
  const player = state.players[seat];
  const handCount = state.deal?.handCounts[seat] ?? 0;
  return (
    <View style={[styles.seat, style, isTurn && styles.seatTurn]}>
      <Text style={styles.seatNick} numberOfLines={1}>
        {player?.isBot ? '🤖 ' : ''}{player?.nickname ?? 'свободно'}
      </Text>
      <Text style={styles.seatCount}>{handCount} карт</Text>
      <Text style={styles.seatFlags} numberOfLines={1}>
        {state.deal?.dealerSeat === seat ? 'дилер · ' : ''}
        {isTurn ? 'ходит…' : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#14532d',
    padding: 12,
  },
  header: {
    marginBottom: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  status: {
    fontSize: 11,
    color: '#bbf7d0',
  },
  dealInfo: {
    flex: 1,
    fontSize: 12,
    color: '#d9f99d',
  },
  leaveButton: {
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  leaveText: {
    color: '#bbf7d0',
    fontSize: 12,
  },
  scoreRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
    gap: 8,
  },
  score: {
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },

  seat: {
    position: 'absolute',
    width: 110,
    backgroundColor: '#fdfdf5',
    borderRadius: 10,
    padding: 6,
    alignItems: 'center',
  },
  seatTurn: {
    borderWidth: 2,
    borderColor: '#facc15',
  },
  seatTop: {
    top: 64,
    alignSelf: 'center',
  },
  seatLeft: {
    left: 0,
    top: '42%',
  },
  seatRight: {
    right: 0,
    top: '42%',
  },
  seatNick: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1c1917',
  },
  seatCount: {
    fontSize: 11,
    color: '#57534e',
    marginTop: 2,
  },
  seatFlags: {
    fontSize: 10,
    color: '#b45309',
    marginTop: 2,
  },

  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 40,
  },
  turnLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fdfdf5',
    marginBottom: 10,
  },
  trick: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },
  trickCard: {
    alignItems: 'center',
    width: 50,
  },
  trickPlayer: {
    fontSize: 9,
    color: '#d9f99d',
    marginTop: 2,
  },

  myArea: {
    marginTop: 8,
  },
  myLabel: {
    fontSize: 12,
    color: '#d9f99d',
    marginBottom: 6,
    textAlign: 'center',
  },
  hand: {
    gap: 6,
    paddingVertical: 4,
    alignItems: 'center',
  },
  handEmpty: {
    color: '#bbf7d0',
    fontSize: 13,
    paddingVertical: 20,
  },

  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modal: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#fdfdf5',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#14532d',
    textAlign: 'center',
  },
  modalLine: {
    fontSize: 14,
    color: '#44403c',
    marginTop: 10,
    textAlign: 'center',
  },
  modalCatch: {
    fontSize: 16,
    fontWeight: '700',
    color: '#b91c1c',
    marginTop: 8,
  },
  modalPenalty: {
    fontSize: 14,
    fontWeight: '600',
    color: '#b45309',
    marginTop: 8,
  },
  modalButton: {
    marginTop: 18,
    backgroundColor: '#16a34a',
    borderRadius: 10,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  modalButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  goatEmoji: {
    fontSize: 44,
    marginBottom: 4,
  },
});
