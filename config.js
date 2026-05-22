import Constants from 'expo-constants';
import { Platform } from 'react-native';

const BACKEND_PORT = 3001;

// Get Expo host info
const rawHost = Constants?.expoConfig?.extra?.expoClient?.hostUri
  || Constants?.manifest?.debuggerHost
  || Constants?.manifest?.hostUri
  || Constants?.debuggerHost
  || null;

const appHost = rawHost ? rawHost.split(':')[0] : null;

// Determine backend host with multiple fallbacks
const backendHost = (() => {
  if (Platform.OS === 'android') {
    // Try detected Expo host first
    if (appHost && appHost !== 'localhost' && appHost !== '127.0.0.1') {
      console.log('[API_CONFIG] Android using Expo host:', appHost);
      return appHost;
    }
    // For Android emulator, use special IP to reach host machine
    console.log('[API_CONFIG] Android using emulator host: 10.0.2.2');
    return '10.0.2.2';
  }

  // iOS or other platforms: use Expo host if available
  if (appHost) {
    console.log('[API_CONFIG] Using Expo host:', appHost);
    return appHost;
  }

  // Final fallback for iOS simulator: localhost
  console.log('[API_CONFIG] Using localhost fallback');
  return 'localhost';
})();

const API_CONFIG = {
  BASE_URL: `http://${backendHost}:${BACKEND_PORT}`,
};

console.log('[API_CONFIG] Connecting to:', API_CONFIG.BASE_URL);

export default API_CONFIG;
