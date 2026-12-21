/**
 * Игровой экран:
 * - шапка: статус соединения, номер раздачи, метка дилера, счёт (штрафы,
 *   очки и трюки команд — крупный шрифт);
 * - три соперника (верх — партнёр, лево — следующий ходящий, право): у каждого
 *   цветная метка команды и карта его текущей взятки — возле его места;
 * - центр: «Ходит: nickname»;
 * - своя рука внизу: тап по карте = playCard, нелегальные приглушены;
 *   своя сыгранная карта — над рукой;
 * - по событию trickEnd — плашка «кто взял взятку» возле места победителя
 *   (spring-in → fade-out, автоскрытие через TRICK_FLASH_MS);
 * - модалки dealEnd («Следующая раздача») и gameOver («Новый матч»).
 */
import { useEffect, useRef } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TRICK_FLASH_MS } from '../config';
import { CardView } from '../components/Card';
import { TableBackground } from '../components/TableBackground';
import { isLegalPlay } from '../rules';
import type { ConnectionStatus } from '../socket';
import { sortCards, type Card, type ClientState, type JoinedPayload } from '../state';
import { TEAM_COLORS, TEAM_NAMES, statusLabel } from './WaitingScreen';

/** Информация о завершённой взятке для плашки «кто взял взятку». */
export interface TrickFlashInfo {
  /** Ключ: новый ключ = перезапуск анимации (несколько взяток подряд). */
  key: number;
  /** Место победившего взятку игрока. */
  winnerSeat: number;
  /** Очки, которые команда победителя взяла в этой взятке. */
  points: number;
  /** Все карты взятки (для показа победителю). */
  cards: Card[];
}

interface GameScreenProps {
  state: ClientState;
  joined: JoinedPayload;
  status: ConnectionStatus;
  onPlayCard: (cardId: string) => void;
  onNextDeal: () => void;
  onRestart: () => void;
  onLeave: () => void;
  /** Последняя взятка (trickEnd); null — плашка скрыта. */
  trickFlash: TrickFlashInfo | null;
}

/** Положение относительно моего места: низ — я, лево — следующий, верх — партнёр, право. */
type Slot = 'bottom' | 'left' | 'top' | 'right';

function slotOf(seat: number, mySeat: number): Slot {
  if (seat === mySeat) return 'bottom';
  if (seat === (mySeat + 1) % 4) return 'left';
  if (seat === (mySeat + 2) % 4) return 'top';
  return 'right';
}

/** Позиция плашки «кто взял взятку» возле места победителя. */
function flashStyleFor(slot: Slot): object {
  switch (slot) {
    case 'bottom':
      return styles.flashBottom;
    case 'left':
      return styles.flashLeft;
    case 'top':
      return styles.flashTop;
    case 'right':
      return styles.flashRight;
  }
}

/** Цветная метка команды (команды: места 0+2 против 1+3). */
function TeamChip({ team }: { team: 0 | 1 }) {
  return (
    <View style={[styles.teamChip, { backgroundColor: TEAM_COLORS[team] }]}>
      <Text style={styles.teamChipText}>{TEAM_NAMES[team]}</Text>
    </View>
  );
}

/**
 * Плашка «кто взял взятку»: ник победителя, очки и все карты взятки.
 * Анимация: spring-in → пауза → fade-out (родитель всё равно снимает плашку
 * через TRICK_FLASH_MS — анимация лишь сглаживает появление и исчезновение).
 */
function TrickFlashBanner({
  flash,
  nickname,
  style,
}: {
  flash: TrickFlashInfo;
  nickname: string;
  style: object;
}) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    anim.setValue(0);
    Animated.sequence([
      Animated.spring(anim, { toValue: 1, speed: 16, bounciness: 10, useNativeDriver: true }),
      Animated.timing(anim, {
        toValue: 0,
        duration: 350,
        delay: TRICK_FLASH_MS - 750,
        useNativeDriver: true,
      }),
    ]).start();
  }, [flash.key, anim]);

  const opacity = anim.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });
  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.flash, style, { opacity, transform: [{ scale }] }]}
    >
      <Text style={styles.flashTitle} numberOfLines={1}>
        🏆 {nickname}
      </Text>
      <Text style={styles.flashPoints}>берёт взятку · +{flash.points}</Text>
      <View style={styles.flashCards}>
        {flash.cards.map((card) => (
          <CardView key={card.id} card={card} small />
        ))}
      </View>
    </Animated.View>
  );
}

export function GameScreen({
  state,
  joined,
  status,
  onPlayCard,
  onNextDeal,
  onRestart,
  onLeave,
  trickFlash,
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

  /**
   * Карта, которую это место сыграло в текущей взятке, — рисуем её возле
   * места игрока (у соперника — в его плашке, у своего — над рукой).
   * За взятку каждое место играет максимум одну карту.
   */
  const playedCardOf = (seat: number): Card | null =>
    deal?.currentTrick.find((t) => t.player === seat)?.card ?? null;

  const flashSeat = trickFlash?.winnerSeat ?? null;
  const myPlayedCard = playedCardOf(mySeat);

  return (
    <TableBackground>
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
          trickCard={playedCardOf(topSeat)}
          highlight={flashSeat === topSeat}
        />
        <OpponentBox
          style={styles.seatLeft}
          state={state}
          seat={leftSeat}
          isTurn={deal !== null && deal.turnSeat === leftSeat}
          trickCard={playedCardOf(leftSeat)}
          highlight={flashSeat === leftSeat}
        />
        <OpponentBox
          style={styles.seatRight}
          state={state}
          seat={rightSeat}
          isTurn={deal !== null && deal.turnSeat === rightSeat}
          trickCard={playedCardOf(rightSeat)}
          highlight={flashSeat === rightSeat}
        />

        {/* ----------------------------------------------------------- центр --- */}
        <View style={styles.center}>
          <Text style={styles.turnLabel} numberOfLines={1}>
            {state.phase === 'playing' ? `Ходит: ${turnNickname}` : 'Раздача завершена'}
          </Text>
        </View>

        {/* ------------------------------ плашка «кто взял взятку» (trickEnd) --- */}
        {trickFlash !== null && (
          <TrickFlashBanner
            flash={trickFlash}
            nickname={
              state.players[trickFlash.winnerSeat]?.nickname ??
              `Место ${trickFlash.winnerSeat + 1}`
            }
            style={flashStyleFor(slotOf(trickFlash.winnerSeat, mySeat))}
          />
        )}

        {/* ------------------------------------------------------- моя рука --- */}
        <View style={styles.myArea}>
          <View style={styles.myLabelRow}>
            <TeamChip team={joined.team} />
            <Text style={styles.myLabel} numberOfLines={1}>
              {myTurn ? 'Ваш ход — тапните по карте' : `Ваша рука (${hand.length})`}
              {deal !== null && deal.dealerSeat === mySeat ? ' · вы дилер' : ''}
            </Text>
          </View>
          {/* Своя карта в текущей взятке — возле руки. */}
          {myPlayedCard !== null && (
            <View style={styles.myPlayed}>
              <CardView card={myPlayedCard} small />
            </View>
          )}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.hand}
          >
            {sortCards(hand).map((card) => {
              // Легальность определяется ведущей КАРТОЙ (не её мастью):
              // ведут козырь (любой из 12) — обязаны ходить козырем, если есть
              // (зеркалит server/src/engine/trick.ts).
              const ledCard = deal?.currentTrick[0]?.card ?? null;
              const legal = isLegalPlay(hand, card, ledCard);
              const playable = myTurn && legal;
              return (
                <CardView
                  key={card.id}
                  card={card}
                  dimmed={!playable}
                  playable={playable}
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
    </TableBackground>
  );
}

/**
 * Место соперника: метка команды, ник, количество карт, маркер хода и дилера,
 * а также карта, сыгранная этим местом в текущей взятке (возле его места).
 */
function OpponentBox({
  style,
  state,
  seat,
  isTurn,
  trickCard,
  highlight,
}: {
  style: object;
  state: ClientState;
  seat: number;
  isTurn: boolean;
  /** Карта этого места в текущей взятке (null — ещё не ходил). */
  trickCard: Card | null;
  /** Место только что взяло взятку (показана плашка trickEnd). */
  highlight: boolean;
}) {
  const player = state.players[seat];
  const handCount = state.deal?.handCounts[seat] ?? 0;
  return (
    <View
      style={[styles.seat, style, isTurn && styles.seatTurn, highlight && styles.seatWin]}
    >
      {player !== null && <TeamChip team={player.team} />}
      <Text style={styles.seatNick} numberOfLines={1}>
        {player?.isBot ? '🤖 ' : ''}{player?.nickname ?? 'свободно'}
      </Text>
      <Text style={styles.seatCount}>{handCount} карт</Text>
      <Text style={styles.seatFlags} numberOfLines={1}>
        {state.deal?.dealerSeat === seat ? 'дилер · ' : ''}
        {isTurn ? 'ходит…' : ''}
      </Text>
      {trickCard !== null && (
        <View style={styles.seatTrickCard}>
          <CardView card={trickCard} small />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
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
  // Крупнее, чем раньше (11 → 14): команда, штраф, очки и трюки —
  // главная линия счёта, её просили увеличивать.
  score: {
    fontSize: 14,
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
  // Подсветка места, взявшего взятку (пока висит плашка trickEnd).
  seatWin: {
    borderWidth: 2,
    borderColor: '#4ade80',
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
  teamChip: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginBottom: 3,
  },
  teamChipText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '700',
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
  // Карта взятки возле места сыгравшего игрока.
  seatTrickCard: {
    marginTop: 4,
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

  // Плашка «кто взял взятку»: позиция — возле места победителя.
  flash: {
    position: 'absolute',
    zIndex: 50,
    maxWidth: 320,
    backgroundColor: '#fffbeb',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#f59e0b',
    padding: 10,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6,
  },
  flashTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#78350f',
  },
  flashPoints: {
    fontSize: 12,
    fontWeight: '600',
    color: '#b45309',
    marginTop: 2,
  },
  flashCards: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 6,
  },
  flashBottom: {
    bottom: 140,
    alignSelf: 'center',
  },
  flashTop: {
    top: 150,
    alignSelf: 'center',
  },
  flashLeft: {
    left: 8,
    top: '24%',
  },
  flashRight: {
    right: 8,
    top: '24%',
  },

  myArea: {
    marginTop: 8,
  },
  myLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 6,
  },
  myLabel: {
    fontSize: 12,
    color: '#d9f99d',
    flexShrink: 1,
  },
  // Своя сыгранная карта в текущей взятке — над рукой.
  myPlayed: {
    alignItems: 'center',
    marginBottom: 4,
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