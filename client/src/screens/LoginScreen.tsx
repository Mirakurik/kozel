/**
 * Экран входа: никнейм и адрес сервера (редактируемый, по умолчанию
 * http://localhost:3000). Хранение — useState, без AsyncStorage.
 */
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { DEFAULT_SERVER_URL, NICKNAME_MAX, NICKNAME_MIN } from '../config';
import { TableBackground } from '../components/TableBackground';
import { WinButton } from '../components/WinButton';
import { WinDialog } from '../components/WinDialog';
import { COLORS } from '../theme';

interface LoginScreenProps {
  /** Последний использованный адрес сервера (пустая строка → дефолт). */
  initialServerUrl: string;
  /** Подключение к серверу: адрес и ник. */
  onConnect: (serverUrl: string, nickname: string) => void;
}

export function LoginScreen({ initialServerUrl, onConnect }: LoginScreenProps) {
  const [serverUrl, setServerUrl] = useState(initialServerUrl || DEFAULT_SERVER_URL);
  const [nickname, setNickname] = useState('');

  const trimmed = nickname.trim();
  const valid =
    trimmed.length >= NICKNAME_MIN &&
    trimmed.length <= NICKNAME_MAX &&
    serverUrl.trim().length > 0;

  const submit = () => {
    if (!valid) return;
    onConnect(serverUrl.trim(), trimmed);
  };

  return (
    <TableBackground>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <WinDialog title="Подкидной дурак">
          <Text style={styles.subtitle}>🐐 4 игрока · 2 команды · козырь — постоянные карты</Text>

          <View style={styles.field}>
            <Text style={styles.label}>Никнейм</Text>
            <TextInput
              style={styles.input}
              value={nickname}
              onChangeText={setNickname}
              placeholder="Ваш ник (1–20 символов)"
              placeholderTextColor="#9e9e9e"
              maxLength={NICKNAME_MAX}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={submit}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Адрес сервера</Text>
            <TextInput
              style={styles.input}
              value={serverUrl}
              onChangeText={setServerUrl}
              placeholder={DEFAULT_SERVER_URL}
              placeholderTextColor="#9e9e9e"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="done"
              onSubmitEditing={submit}
            />
          </View>

          <WinButton
            label="Подключиться"
            onPress={submit}
            disabled={!valid}
            style={styles.button}
          />

          {trimmed.length > 0 && !valid && (
            <Text style={styles.hint}>Никнейм: от {NICKNAME_MIN} до {NICKNAME_MAX} символов</Text>
          )}
        </WinDialog>
      </KeyboardAvoidingView>
    </TableBackground>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  subtitle: {
    fontSize: 13,
    color: '#57534e',
    textAlign: 'center',
    marginBottom: 6,
  },
  field: {
    alignSelf: 'stretch',
    marginTop: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#44403c',
    marginBottom: 6,
  },
  // Поле ввода «утоплено» в панель: тёмная кромка сверху-слева,
  // светлая снизу-справа (классический edit control Windows).
  input: {
    borderWidth: 2,
    borderTopColor: COLORS.winShadow,
    borderLeftColor: COLORS.winShadow,
    borderBottomColor: '#ffffff',
    borderRightColor: '#ffffff',
    borderRadius: 2,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 16,
    color: '#1c1917',
    backgroundColor: '#ffffff',
  },
  button: {
    alignSelf: 'stretch',
    marginTop: 20,
  },
  hint: {
    marginTop: 10,
    fontSize: 12,
    color: '#b91c1c',
    textAlign: 'center',
  },
});
