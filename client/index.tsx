import { registerRootComponent } from 'expo';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import App from './App';

// registerRootComponent вызывается из Expo Go / dev client;
// в Expo SDK 52 это стандартная точка входа (см. main в package.json).
// SafeAreaProvider даёт useSafeAreaInsets отступы безопасной зоны
// (статус-бар, вырез, жест-бар) — без него контент уходит под строку
// состояния телефона (баг из живого теста, см. TODO.md).
registerRootComponent(
  function Root() {
    return (
      <SafeAreaProvider>
        <App />
      </SafeAreaProvider>
    );
  },
);