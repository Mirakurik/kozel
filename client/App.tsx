/**
 * Корневой компонент: роутинг по фазе игры.
 *
 * - нет подключения → LoginScreen (ник + адрес сервера);
 * - фаза 'waiting' → WaitingScreen;
 * - 'playing' / 'dealEnd' / 'gameOver' → GameScreen;
 * - ошибки сервера показываются тостом с автоскрытием;
 * - статус соединения индицируется на экранах.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TOAST_TIMEOUT_MS } from './src/config';
import { GameScreen } from './src/screens/GameScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { WaitingScreen } from './src/screens/WaitingScreen';
import { GameClient, type ConnectionStatus } from './src/socket';
import type { ClientState, JoinedPayload } from './src/state';

interface ToastState {
  message: string;
  /** Ключ, чтобы каждый новый тост перезапускал автоскрытие. */
  key: number;
}

export default function App() {
  const [serverUrl, setServerUrl] = useState('');
  const [state, setState] = useState<ClientState | null>(null);
  const [joined, setJoined] = useState<JoinedPayload | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [toast, setToast] = useState<ToastState | null>(null);

  const clientRef = useRef<GameClient | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastKeyRef = useRef(0);

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    toastKeyRef.current += 1;
    setToast({ message, key: toastKeyRef.current });
    toastTimerRef.current = setTimeout(() => setToast(null), TOAST_TIMEOUT_MS);
  }, []);

  // GameClient живёт всё время работы приложения: создаётся один раз,
  // обработчики шлют обновления в React-состояние и тосты об ошибках.
  if (clientRef.current === null) {
    clientRef.current = new GameClient({
      onState: setState,
      onEvent: () => {
        // События движка нужны только для анимаций; состояние приходит
        // отдельно (сервер слёт 'state' после каждого события) — игнорируем.
      },
      onJoined: setJoined,
      onError: showToast,
      onStatus: setStatus,
    });
  }

  // При размонтировании — корректно закрыть сокет и таймер тоста.
  useEffect(() => {
    const client = clientRef.current;
    return () => {
      client?.disconnect();
      if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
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
    setStatus('idle');
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const client = clientRef.current;
  const inGame = state !== null && joined !== null && status !== 'idle';

  return (
    <View style={styles.root}>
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
    backgroundColor: '#14532d',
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
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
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
