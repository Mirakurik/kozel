/**
 * Экран входа: никнейм и адрес сервера (редактируемый, по умолчанию
 * http://localhost:3000). Хранение — useState, без AsyncStorage.
 */
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { DEFAULT_SERVER_URL, NICKNAME_MAX, NICKNAME_MIN } from '../config';
import { TableBackground } from '../components/TableBackground';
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
        <View style={styles.card}>
          <Text style={styles.title}>Подкидной дурак</Text>
          <Text style={styles.subtitle}>🐐 4 игрока · 2 команды · козырь — постоянные карты</Text>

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

          <Pressable
            style={({ pressed }) => [styles.button, (!valid || pressed) && styles.buttonDisabled]}
            onPress={submit}
            disabled={!valid}
          >
            <Text style={styles.buttonText}>Подключиться</Text>
          </Pressable>

          {trimmed.length > 0 && !valid && (
            <Text style={styles.hint}>Никнейм: от {NICKNAME_MIN} до {NICKNAME_MAX} символов</Text>
          )}
        </View>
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
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#fdfdf5',
    borderRadius: 16,
    padding: 20,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: '#14532d',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    color: '#57534e',
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 18,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#44403c',
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    borderWidth: 1.5,
    borderColor: '#d6d3d1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: '#1c1917',
    backgroundColor: '#ffffff',
  },
  button: {
    marginTop: 22,
    backgroundColor: COLORS.btnGreen,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
  },
  buttonDisabled: {
    backgroundColor: '#a3a3a3',
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  hint: {
    marginTop: 10,
    fontSize: 12,
    color: '#b91c1c',
    textAlign: 'center',
  },
});
