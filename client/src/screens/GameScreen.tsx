/**
 * Игровой экран (XP-стиль, docs/UI_STYLE.md §5–7):
 * - шапка: статус соединения, номер раздачи, метка дилера;
 * - соперники вокруг стола: аватар (инициал или 🤖) в кольце цвета команды,
 *   золотой пульс при ходе (Animated.loop), веер рубашек, ник и счётчик карт;
 * - центр стола: 4 слота карт взятки крест-накрест (низ/лево/верх/право)
 *   и метка «Ходит: …»;
 * - trickEnd: карты взятки летят к победителю (trickFlight, FLY_TO_WINNER_MS),
 *   затем возле места победителя — плашка «кто взял взятку» (trickFlash);
 * - своя рука внизу: карты влетают с задержкой при раздаче (staggered),
 *   играбельные подсвечены (playable), нелегальные приглушены;
 * - модалки dealEnd («Следующая раздача») и gameOver («Новый матч») —
 *   классические окна Windows (WinDialog) с бевел-кнопками (WinButton);
 * - счёт команд: компактные тёмные панели по бокам от верхнего игрока
 *   (моя команда слева, соперники справа; XP-стиль, врезка);
 */
import { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FLY_TO_WINNER_MS, TRICK_FLASH_MS } from '../config';
import { CardView } from '../components/Card';
import { CardBack } from '../components/CardBack';
import { TableBackground } from '../components/TableBackground';
import { WinButton } from '../components/WinButton';
import { WinDialog } from '../components/WinDialog';
import { isLegalPlay } from '../rules';
import type { ConnectionStatus } from '../socket';
import {
  sortCards,
  type Card,
  type ClientDeal,
  type ClientState,
  type JoinedPayload,
} from '../state';
import { COLORS } from '../theme';
import { shadow, textShadow } from '../shadow';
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
  /**
   * Снимок карт взятки с привязкой к местам (в порядке хода) — делается
   * в App.tsx по событию trickEnd ДО прихода state с очищенной currentTrick.
   * Нужен анимации «сбор взятки»: каждая карта вылетает из своего слота.
   */
  plays: { card: Card; player: number }[];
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
  /** Та же взятка для анимации «сбор взятки»; null — анимация не идёт. */
  trickFlight: TrickFlashInfo | null;
}

/** Положение относительно моего места: низ — я, лево — следующий, верх — партнёр, право. */
type Slot = 'bottom' | 'left' | 'top' | 'right';

function slotOf(seat: number, mySeat: number): Slot {
  if (seat === mySeat) return 'bottom';
  if (seat === (mySeat + 1) % 4) return 'left';
  if (seat === (mySeat + 2) % 4) return 'top';
  return 'right';
}

/** Обратное отображение: место игрока для данного слота креста в центре. */
function seatOfSlot(slot: Slot, mySeat: number): number {
  switch (slot) {
    case 'bottom':
      return mySeat;
    case 'left':
      return (mySeat + 1) % 4;
    case 'top':
      return (mySeat + 2) % 4;
    case 'right':
      return (mySeat + 3) % 4;
  }
}

const SLOTS: Slot[] = ['top', 'left', 'right', 'bottom'];

/** Позиция слота внутри квадратной области взятки (180×180). */
const SLOT_STYLE: Record<Slot, object> = {
  top: { top: 0, alignSelf: 'center' },
  bottom: { bottom: 0, alignSelf: 'center' },
  left: { left: 0, top: '50%', marginTop: -34 },
  right: { right: 0, top: '50%', marginTop: -34 },
};

/** Левый-верхний угол малой карты (44×68) в слоте — старт полёта к победителю. */
const SLOT_TOPLEFT: Record<Slot, { x: number; y: number }> = {
  top: { x: 68, y: 0 },
  bottom: { x: 68, y: 112 },
  left: { x: 0, y: 56 },
  right: { x: 136, y: 56 },
};

/** Направление «от центра к месту» — куда летят собранные карты. */
const SLOT_DIR: Record<Slot, { x: number; y: number }> = {
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/** Дистанция полёта карт взятки к победителю (пиксели от слота). */
const FLY_DIST = 130;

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
 * Бейдж раздающего: золотая «фишка» с буквой D. Заметный визуальный
 * маркер дилера (баг живого теста: текстовой метки «дилер» было не видно).
 * Ставится в угол аватара (соперники) или в строку своей метки; следует за
 * dealerSeat — дилер ротируется каждую раздачу (nextDeal).
 */
function DealerBadge({ style }: { style?: object }) {
  return (
    <View style={[styles.dealerBadge, style]} pointerEvents="none">
      <Text style={styles.dealerBadgeText}>D</Text>
    </View>
  );
}

/**
 * Компактная панель счёта команды — стоит по бокам от верхнего игрока
 * (партнёра): слева моя команда, справа соперники. XP-стиль: тёмная
 * врезанная панель (бевел: тёмная кромка сверху-слева, светлая снизу-
 * справа). Очки — крупно; ниже штраф и трюки (отдельными строками,
 * чтобы ничего не обрезалось на узких экранах).
 */
function TeamScorePanel({
  team,
  state,
  deal,
  side,
}: {
  team: 0 | 1;
  state: ClientState;
  deal: ClientDeal | null;
  side: 'left' | 'right';
}) {
  return (
    <View
      style={[
        styles.scorePanel,
        side === 'left' ? styles.scorePanelLeft : styles.scorePanelRight,
      ]}
    >
      <Text style={[styles.scoreName, { color: TEAM_COLORS[team] }]} numberOfLines={1}>
        {TEAM_NAMES[team]}
      </Text>
      {deal !== null && <Text style={styles.scorePoints}>{deal.teamPoints[team]}</Text>}
      <Text style={styles.scoreMeta} numberOfLines={1}>
        штраф {state.penalties[team]}
      </Text>
      {deal !== null && (
        <Text style={styles.scoreMeta} numberOfLines={1}>
          трюки {deal.tricksTaken[team]}
        </Text>
      )}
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

/**
 * Золотой пульс «ходит…» вокруг аватара (Animated.loop: пульсация
 * прозрачности и масштаба кольца). Останавливается при размонтировании.
 */
function TurnPulse() {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 1, duration: 650, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0, duration: 650, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [anim]);

  const opacity = anim.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] });
  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.3] });

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.pulseRing, { opacity, transform: [{ scale }] }]}
    />
  );
}

/**
 * Веер рубашек соперника: до 6 маленьких рубашек с нахлёстом и лёгким
 * раскрытием (поворот вокруг нижнего края), справа — точный счётчик карт.
 */
function BackFan({ count }: { count: number }) {
  const shown = Math.min(count, 6);
  return (
    <View style={styles.backFan}>
      {Array.from({ length: shown }).map((_, i) => (
        <CardBack
          key={i}
          width={24}
          height={34}
          style={{
            marginLeft: i === 0 ? 0 : -14,
            transform: [{ rotate: `${(i - (shown - 1) / 2) * 5}deg` }],
            transformOrigin: '50% 100%',
          }}
        />
      ))}
      <Text style={styles.fanCount}>{count}</Text>
    </View>
  );
}

/**
 * Карта своей руки с анимацией раздачи: при монтировании (новая карта в
 * руке) влетает сверху с задержкой index*55 мс — карты «раздаются» по
 * одной. Только transform/opacity (на RN-web native driver не используется).
 */
function HandCard({
  card,
  index,
  playable,
  dimmed,
  onPress,
}: {
  card: Card;
  index: number;
  playable: boolean;
  dimmed: boolean;
  /** undefined — карта некликабельна (не мой ход или нелегальна). */
  onPress?: () => void;
}) {
  const anim = useRef(new Animated.Value(0)).current;

  // index намеренно фиксируется при монтировании (stagger раздачи);
  // при пересортировке руки карта не перемонтируется (key = card.id).
  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 260,
      delay: Math.min(index, 11) * 55,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const opacity = anim.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [-70, 0] });

  return (
    <Animated.View style={{ opacity, transform: [{ translateY }] }}>
      <CardView card={card} dimmed={dimmed} playable={playable} onPress={onPress} />
    </Animated.View>
  );
}

/**
 * Карта, летящая из своего слота центра стола к победителю взятки.
 * Старт/цель — детерминированные координаты внутри области взятки (без
 * измерений layout): карта вылетает из своего слота в направлении места
 * победителя, в конце — уменьшение и затухание.
 */
function FlyingCard({
  card,
  from,
  to,
  delay,
}: {
  card: Card;
  from: { x: number; y: number };
  to: { x: number; y: number };
  delay: number;
}) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      // Полёт заканчивается до того, как App снимет trickFlight
      // (FLY_TO_WINNER_MS): 580 мс + stagger (max 135 мс) < 750 мс.
      toValue: 1,
      duration: FLY_TO_WINNER_MS - 170,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [anim, delay]);

  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, to.x - from.x],
  });
  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, to.y - from.y],
  });
  const opacity = anim.interpolate({
    inputRange: [0, 0.65, 1],
    outputRange: [1, 1, 0],
  });
  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [1, 0.75] });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.flyingCard,
        {
          left: from.x,
          top: from.y,
          opacity,
          transform: [{ translateX }, { translateY }, { scale }],
        },
      ]}
    >
      <CardView card={card} small />
    </Animated.View>
  );
}

/**
 * Слой «сбора взятки»: карты из trickFlight.plays вылетают из своих слотов
 * к месту победителя. Рендерится внутри области взятки (absolute fill).
 */
function TrickFlightLayer({ flight, mySeat }: { flight: TrickFlashInfo; mySeat: number }) {
  const dir = SLOT_DIR[slotOf(flight.winnerSeat, mySeat)];
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {flight.plays.map((play, i) => {
        const from = SLOT_TOPLEFT[slotOf(play.player, mySeat)];
        return (
          <FlyingCard
            key={`${flight.key}-${play.card.id}`}
            card={play.card}
            from={from}
            to={{ x: from.x + dir.x * FLY_DIST, y: from.y + dir.y * FLY_DIST }}
            delay={i * 45}
          />
        );
      })}
    </View>
  );
}

/**
 * Область взятки в центре стола: 4 слота крест-накрест (низ — я, лево —
 * следующий ходящий, верх — партнёр, право). В слоте — карта, которую это
 * место сыграло (currentTrick привязан к местам). При trickFlight — слой
 * полёта собранных карт к победителю.
 */
function TrickArea({
  deal,
  mySeat,
  flight,
}: {
  deal: ClientDeal | null;
  mySeat: number;
  flight: TrickFlashInfo | null;
}) {
  return (
    <View style={styles.trickArea}>
      {SLOTS.map((slot) => {
        const play =
          deal?.currentTrick.find((t) => t.player === seatOfSlot(slot, mySeat)) ?? null;
        return (
          <View key={slot} style={[styles.trickSlot, SLOT_STYLE[slot]]}>
            {play !== null ? (
              <CardView card={play.card} small />
            ) : (
              <View style={styles.slotEmpty} />
            )}
          </View>
        );
      })}
      {flight !== null && <TrickFlightLayer flight={flight} mySeat={mySeat} />}
    </View>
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
  trickFlight,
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

  const flashSeat = trickFlash?.winnerSeat ?? null;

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
            <WinButton
              label="Выйти"
              variant="gray"
              onPress={onLeave}
              style={styles.leaveButton}
              textStyle={styles.leaveText}
            />
          </View>
        </View>

        {/* ------------------------- счёт команд по бокам от верхнего игрока --- */}
        {/* Слева — моя команда, справа — соперники (решение игрока). */}
        <TeamScorePanel team={joined.team} state={state} deal={deal} side="left" />
        <TeamScorePanel
          team={(1 - joined.team) as 0 | 1}
          state={state}
          deal={deal}
          side="right"
        />

        {/* --------------------------------------------------------- соперники --- */}
        <OpponentBox
          style={styles.seatTop}
          state={state}
          seat={topSeat}
          isTurn={deal !== null && deal.turnSeat === topSeat}
          highlight={flashSeat === topSeat}
        />
        <OpponentBox
          style={styles.seatLeft}
          state={state}
          seat={leftSeat}
          isTurn={deal !== null && deal.turnSeat === leftSeat}
          highlight={flashSeat === leftSeat}
        />
        <OpponentBox
          style={styles.seatRight}
          state={state}
          seat={rightSeat}
          isTurn={deal !== null && deal.turnSeat === rightSeat}
          highlight={flashSeat === rightSeat}
        />

        {/* ----------------------------------------------------------- центр --- */}
        <View style={styles.center}>
          <TrickArea deal={deal} mySeat={mySeat} flight={trickFlight} />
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
            {deal !== null && deal.dealerSeat === mySeat && <DealerBadge />}
            <Text style={styles.myLabel} numberOfLines={1}>
              {myTurn ? 'Ваш ход — тапните по карте' : `Ваша рука (${hand.length})`}
              {deal !== null && deal.dealerSeat === mySeat ? ' · вы дилер' : ''}
            </Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.hand}
          >
            {sortCards(hand).map((card, index) => {
              // Легальность определяется ведущей КАРТОЙ (не её мастью):
              // ведут козырь (любой из 12) — обязаны ходить козырем, если есть
              // (зеркалит server/src/engine/trick.ts).
              const ledCard = deal?.currentTrick[0]?.card ?? null;
              // Принудительная ♦A: первый розыгрыш матча, ПЕРВАЯ взятка,
              // ведущий обязан сыграть ♦A. Условие зеркалит сервер
              // (server/src/engine/game.ts playCard/legalCards):
              // firstDeal && взятка пуста && трюков ещё не взято.
              const forcedCardId =
                deal !== null &&
                deal.firstDeal &&
                deal.currentTrick.length === 0 &&
                deal.tricksTaken[0] + deal.tricksTaken[1] === 0
                  ? 'Ad'
                  : null;
              const legal = isLegalPlay(hand, card, ledCard, forcedCardId);
              const playable = myTurn && legal;
              return (
                <HandCard
                  key={card.id}
                  card={card}
                  index={index}
                  dimmed={!playable}
                  playable={playable}
                  // Не мой ход или нелегальная карта → onPress не передаётся:
                  // Card disables Pressable, тосты «ход отклонён» исчезают
                  // (баг из живого теста: клик вне хода → ошибка сервера).
                  onPress={playable ? () => onPlayCard(card.id) : undefined}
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
              <WinDialog title={`Итог раздачи ${deal?.dealNumber ?? ''}`}>
                <Text style={styles.modalLine}>
                  {TEAM_NAMES[0]}: {state.lastResult.teamPoints[0]} ·{' '}
                  {TEAM_NAMES[1]}: {state.lastResult.teamPoints[1]}
                </Text>
                {state.lastResult.winner !== null ? (
                  <Text style={styles.modalLine}>
                    Роздачу берёт{' '}
                    <Text style={{ color: TEAM_COLORS[state.lastResult.winner], fontWeight: '700' }}>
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
                <WinButton
                  label="Следующая раздача"
                  onPress={onNextDeal}
                  style={styles.modalButton}
                />
              </WinDialog>
            </View>
          </Modal>
        )}

        {/* ------------------------------------------------ модалка gameOver --- */}
        {state.phase === 'gameOver' && (
          <Modal transparent visible animationType="fade">
            <View style={styles.overlay}>
              <WinDialog title="Матч окончен">
                <Text style={styles.goatEmoji}>🐐</Text>
                <Text style={styles.modalTitle}>
                  {state.goatTeam !== null
                    ? `${TEAM_NAMES[state.goatTeam]} — козёл!`
                    : 'Игра окончена'}
                </Text>
                <Text style={styles.modalLine}>
                  {TEAM_NAMES[0]}: {state.penalties[0]} · {TEAM_NAMES[1]}: {state.penalties[1]}
                </Text>
                <WinButton
                  label="Новый матч"
                  variant="gold"
                  onPress={onRestart}
                  style={styles.modalButton}
                />
              </WinDialog>
            </View>
          </Modal>
        )}
      </View>
    </TableBackground>
  );
}

/**
 * Место соперника: аватар (инициал или 🤖) в кольце цвета команды, чип
 * команды (как у своей плашки), золотой пульс при ходе, ник, веер рубашек
 * со счётчиком, метки дилера/хода.
 * Карта взятки больше не рисуется здесь — все 4 карты лежат в центре стола.
 */
function OpponentBox({
  style,
  state,
  seat,
  isTurn,
  highlight,
}: {
  style: object;
  state: ClientState;
  seat: number;
  isTurn: boolean;
  /** Место только что взяло взятку (показана плашка trickEnd). */
  highlight: boolean;
}) {
  const player = state.players[seat];
  const handCount = state.deal?.handCounts[seat] ?? 0;
  const team = player?.team ?? 0;
  const initial = player?.isBot
    ? '🤖'
    : (player?.nickname?.charAt(0).toUpperCase() ?? '?');
  const isDealer = state.deal?.dealerSeat === seat;
  return (
    <View style={[styles.seat, style, highlight && styles.seatWin]}>
      <View style={styles.avatarWrap}>
        {isTurn && <TurnPulse />}
        <View style={[styles.avatar, { borderColor: TEAM_COLORS[team] }]}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>
        {isDealer && <DealerBadge style={styles.dealerBadgeCorner} />}
      </View>
      {/* Чип команды — как у своей плашки (myLabelRow); пустое место — без чипа. */}
      {player !== undefined && <TeamChip team={team} />}
      <Text style={styles.seatNick} numberOfLines={1}>
        {player?.nickname ?? 'свободно'}
      </Text>
      <BackFan count={handCount} />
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
  // Бевел-кнопка в шапке: компактная (переопределение размеров/текста).
  leaveButton: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderWidth: 2,
  },
  leaveText: {
    fontSize: 12,
  },
  // Счёт команд по бокам от верхнего игрока: компактные тёмные врезанные
  // панели (XP Hearts) — бевел: тёмная кромка сверху-слева, светлая снизу-
  // справа. Слева — моя команда, справа — соперники. Проценты вместо пикселей,
  // чтобы панели не наезжали на верхнего игрока даже на узких экранах.
  scorePanel: {
    position: 'absolute',
    top: 64,
    width: '28%',
    backgroundColor: COLORS.panelDark,
    borderWidth: 2,
    borderTopColor: 'rgba(0, 0, 0, 0.45)',
    borderLeftColor: 'rgba(0, 0, 0, 0.45)',
    borderBottomColor: 'rgba(255, 255, 255, 0.28)',
    borderRightColor: 'rgba(255, 255, 255, 0.28)',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 5,
    alignItems: 'center',
    gap: 1,
  },
  scorePanelLeft: {
    left: '2%',
  },
  scorePanelRight: {
    right: '2%',
  },
  scoreName: {
    fontSize: 11,
    fontWeight: '800',
  },
  // Очки — крупно (главная линия счёта).
  scorePoints: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.panelText,
  },
  scoreMeta: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.panelText,
    opacity: 0.85,
  },

  seat: {
    position: 'absolute',
    width: 110,
    // Тёмная подложка вместо белой плашки (XP-стиль: аватары на сукне).
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    borderRadius: 12,
    padding: 6,
    alignItems: 'center',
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
  // ------------------------------------------------------- бейдж дилера ---
  // Золотая «фишка» с буквой D — заметный маркер раздающего (баг живого
  // теста: мелкого текста «дилер» было не видно). Стили в духе XP-бевела:
  // тёмная кромка вокруг золотого круга.
  dealerBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#fbbf24',
    borderWidth: 1.5,
    borderColor: '#78350f',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dealerBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#451a03',
  },
  // Угол аватара соперника (справа сверху; кольцо хода — слева сверху).
  dealerBadgeCorner: {
    position: 'absolute',
    top: -4,
    right: -4,
  },
  seatNick: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
    marginTop: 3,
    // Тень для читаемости на сукне (shadow.ts: web → CSS textShadow).
    ...textShadow('rgba(0, 0, 0, 0.6)', 2),
  },
  // Точный счётчик карт рядом с веером рубашек.
  fanCount: {
    fontSize: 11,
    fontWeight: '700',
    color: '#fef3c7',
    marginLeft: 6,
    alignSelf: 'center',
  },
  seatFlags: {
    fontSize: 10,
    color: '#fbbf24',
    marginTop: 2,
  },

  // ------------------------------------------------- аватары и веер карт ---
  avatarWrap: {
    width: 48,
    height: 48,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3,
    backgroundColor: '#0b3d22',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 19,
    fontWeight: '700',
    color: '#fef3c7',
  },
  // Золотое пульсирующее кольцо хода (анимируется в TurnPulse).
  pulseRing: {
    position: 'absolute',
    top: -5,
    left: -5,
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 3,
    borderColor: '#facc15',
  },
  backFan: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: 4,
    height: 38,
  },

  // ------------------------------------------------------- центр: взятка ---
  // Область креста-накрест: 4 слота по 44×68 (малая карта) на 180×180.
  trickArea: {
    width: 180,
    height: 180,
  },
  trickSlot: {
    position: 'absolute',
    width: 44,
    height: 68,
  },
  // Пустой слот — едва заметная разметка места карты.
  slotEmpty: {
    width: 44,
    height: 68,
    borderRadius: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  // Летящая карта «сбора взятки» (поверх слотов).
  flyingCard: {
    position: 'absolute',
    zIndex: 40,
  },

  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  turnLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fdfdf5',
    marginTop: 10,
    marginBottom: 4,
    ...textShadow('rgba(0, 0, 0, 0.6)', 2),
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
    ...shadow('#000', 8, { offset: { width: 0, height: 2 }, opacity: 0.3 }),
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
  // Текст на светло-сером теле окна (WinDialog).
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
  // Бевел-кнопка внутри окна (переопределение — только отступ).
  modalButton: {
    marginTop: 18,
    alignSelf: 'stretch',
  },
  goatEmoji: {
    fontSize: 44,
    marginBottom: 4,
  },
});