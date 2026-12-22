/**
 * Корневой компонент: роутинг по фазе игры.
 *
 * - нет подключения → LoginScreen (ник + адрес сервера);
 * - фаза 'waiting' → WaitingScreen;
 * - 'playing' / 'dealEnd' / 'gameOver' → GameScreen;
 * - события trickEnd запускают сбор взятки (карты летят к победителю,
 *   FLY_TO_WINNER_MS) и плашку «кто взял взятку» на TRICK_FLASH_MS;
 * - ошибки сервера показываются тостом с автоскрытием;
 * - статус соединения индицируется на экранах;
 * - корневой View учитывает безопасную зону (отступы под строку состояния
 *   и жест-бар — баг из живого теста: контент перекрывал часы/батарею).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TRICK_FLASH_MS, FLY_TO_WINNER_MS, TOAST_TIMEOUT_MS } from './src/config';
import { shadow } from './src/shadow';
import { COLORS } from './src/theme';
import { GameScreen, type TrickFlashInfo } from './src/screens/GameScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { WaitingScreen } from './src/screens/WaitingScreen';
import { GameClient, type ConnectionStatus } from './src/socket';
import type { ClientState, GameEvent, JoinedPayload } from './src/state';

interface ToastState {
  message: string;
  /** Ключ, чтобы каждый новый тост перезапускал автоскрытие. */
  key: number;
}

export default function App() {
  // Отступы безопасной зоны: контент не должен уходить под строку состояния
  // телефона (часы/батарея) и жест-бар внизу. На десктоп-веб insets = 0.
  const insets = useSafeAreaInsets();
  const [serverUrl, setServerUrl] = useState('');
  const [state, setState] = useState<ClientState | null>(null);
  const [joined, setJoined] = useState<JoinedPayload | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [toast, setToast] = useState<ToastState | null>(null);
  // Последняя взятка (trickEnd): плашка «кто взял взятку» возле места победителя.
  const [trickFlash, setTrickFlash] = useState<TrickFlashInfo | null>(null);
  // Та же взятка, но для анимации «сбор взятки»: карты летят к победителю
  // сразу по событию, плашка показывается после полёта (FLY_TO_WINNER_MS).
  const [trickFlight, setTrickFlight] = useState<TrickFlashInfo | null>(null);

  // Зеркало последнего state: по событию trickEnd нужно успеть снять
  // currentTrick (карты + места) ДО прихода state с очищенной взяткой —
  // сервер шлёт 'event' раньше 'state' (server/src/room.ts).
  const stateRef = useRef<ClientState | null>(null);
  stateRef.current = state;

  const clientRef = useRef<GameClient | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastKeyRef = useRef(0);
  const flashKeyRef = useRef(0);

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    toastKeyRef.current += 1;
    setToast({ message, key: toastKeyRef.current });
    toastTimerRef.current = setTimeout(() => setToast(null), TOAST_TIMEOUT_MS);
  }, []);

  // Событие trickEnd → сначала анимация «сбор взятки» (карты летят к
  // победителю, FLY_TO_WINNER_MS), затем плашка «кто взял взятку» на время
  // TRICK_FLASH_MS (ключ перезапускает анимации при взятках подряд).
  const showTrickFlash = useCallback(
    (event: Extract<GameEvent, { type: 'trickEnd' }>) => {
      if (flashTimerRef.current !== null) clearTimeout(flashTimerRef.current);
      if (flightTimerRef.current !== null) clearTimeout(flightTimerRef.current);
      flashKeyRef.current += 1;
      // Снимок взятки с привязкой к местам — из state до его очистки
      // сервером; нужен анимации полёта карт из слотов к победителю.
      const plays = (stateRef.current?.deal?.currentTrick ?? []).map((t) => ({
        card: t.card,
        player: t.player,
      }));
      const info: TrickFlashInfo = {
        key: flashKeyRef.current,
        winnerSeat: event.winnerSeat,
        points: event.points,
        cards: event.cards,
        plays,
      };
      setTrickFlight(info);
      flightTimerRef.current = setTimeout(() => {
        setTrickFlash(info);
        flashTimerRef.current = setTimeout(() => {
          setTrickFlash(null);
          setTrickFlight(null);
        }, TRICK_FLASH_MS);
      }, FLY_TO_WINNER_MS);
    },
    [],
  );

  // GameClient живёт всё время работы приложения: создаётся один раз,
  // обработчики шлют обновления в React-состояние и тосты об ошибках.
  if (clientRef.current === null) {
    clientRef.current = new GameClient({
      onState: setState,
      onEvent: (event) => {
        if (event.type === 'trickEnd') showTrickFlash(event);
      },
      onJoined: setJoined,
      onError: showToast,
      onStatus: setStatus,
    });
  }

  // При размонтировании — корректно закрыть сокет и таймеры тоста и плашки.
  useEffect(() => {
    const client = clientRef.current;
    return () => {
      client?.disconnect();
      if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
      if (flashTimerRef.current !== null) clearTimeout(flashTimerRef.current);
      if (flightTimerRef.current !== null) clearTimeout(flightTimerRef.current);
    };
  }, []);

  const handleConnect = useCallback(
    (url: string, nickname: string) => {
      setServerUrl(url);
      clientRef.current?.connect(url, nickname);
    },
    [],
  );

  const handleLeave = useCallback(() => {
    clientRef.current?.disconnect();
    // serverUrl сохраняем: экран входа предзаполнит последний адрес.
    setState(null);
    setJoined(null);
    setTrickFlash(null);
    setTrickFlight(null);
    setStatus('idle');
    if (flashTimerRef.current !== null) clearTimeout(flashTimerRef.current);
    if (flightTimerRef.current !== null) clearTimeout(flightTimerRef.current);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const client = clientRef.current;
  const inGame = state !== null && joined !== null && status !== 'idle';

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      {!inGame || state === null || joined === null ? (
        <LoginScreen initialServerUrl={serverUrl} onConnect={handleConnect} />
      ) : state.phase === 'waiting' ? (
        <WaitingScreen
          state={state}
          joined={joined}
          status={status}
          onLeave={handleLeave}
          onAddBot={() => client.addBot()}
        />
      ) : (
        <GameScreen
          state={state}
          joined={joined}
          status={status}
          onPlayCard={(cardId) => client.playCard(cardId)}
          onNextDeal={() => client.nextDeal()}
          onRestart={() => client.restart()}
          onLeave={handleLeave}
          trickFlash={trickFlash}
          trickFlight={trickFlight}
        />
      )}

      {toast !== null && (
        <View key={toast.key} style={styles.toast}>
          <Text style={styles.toastText} numberOfLines={3}>
            {toast.message}
          </Text>
          <Pressable style={styles.toastClose} onPress={dismissToast}>
            <Text style={styles.toastCloseText}>✕</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    // Полосы safe-area (над/под экраном) — продолжение деревянного канта стола.
    backgroundColor: COLORS.wood,
  },
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#7f1d1d',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#fca5a5',
    // Тень тоста (shadow.ts: web → CSS boxShadow, native → shadow* + elevation).
    ...shadow('#000', 6, { offset: { width: 0, height: 2 }, opacity: 0.3 }),
    elevation: 4,
  },
  toastText: {
    flex: 1,
    color: '#fee2e2',
    fontSize: 13,
  },
  toastClose: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  toastCloseText: {
    color: '#fca5a5',
    fontSize: 14,
    fontWeight: '700',
  },
});
