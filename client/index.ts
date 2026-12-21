import { registerRootComponent } from 'expo';

import App from './App';

// registerRootComponent вызывается из Expo Go / dev client;
// в Expo SDK 52 это стандартная точка входа (см. main в package.json).
registerRootComponent(App);
