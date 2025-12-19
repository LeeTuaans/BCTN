import AsyncStorage from '@react-native-async-storage/async-storage'
import { createClient, processLock } from '@supabase/supabase-js'
import Constants from 'expo-constants'
import { AppState } from 'react-native'
import 'react-native-url-polyfill/auto'

//  FIX: expoConfig chỉ work trong dev, production build dùng manifest2
const getConfig = () => {
  // Try expoConfig first (Expo Go/Dev)
  if (Constants.expoConfig?.extra) {
    return Constants.expoConfig.extra;
  }
  // Fallback to manifest2 (EAS Build)
  if (Constants.manifest2?.extra?.expoClient?.extra) {
    return Constants.manifest2.extra.expoClient.extra;
  }
  // Fallback to manifest (Classic builds)
  if (Constants.manifest?.extra) {
    return Constants.manifest.extra;
  }
  //  Last resort: throw error nếu không tìm thấy config
  console.error('❌ CRITICAL: Cannot find Supabase configuration in any source!');
  throw new Error('Missing Supabase configuration. Check app.config.js and .env file');
};

const config = getConfig();
const supabaseUrl = config.supabaseUrl;
const supabaseAnonKey = config.supabaseAnonKey;

// Debug logging for production
console.log('Supabase Config:', {
  url: supabaseUrl?.substring(0, 30) + '...',
  hasKey: !!supabaseAnonKey,
  keyLength: supabaseAnonKey?.length,
  source: Constants.expoConfig ? 'expoConfig' : Constants.manifest2 ? 'manifest2' : Constants.manifest ? 'manifest' : 'hardcoded'
})

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('❌ SUPABASE CONFIG MISSING!', {
    url: !!supabaseUrl,
    key: !!supabaseAnonKey
  })
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    lock: processLock,
  },
  realtime: {
    params: {
      eventsPerSecond: 10
    },
    //  Optimize cho mobile - tăng timeout để tránh disconnect
    heartbeatIntervalMs: 15000, // 15s thay vì 30s default
    reconnectAfterMs: (tries) => Math.min(tries * 500, 5000), // Max 5s
    timeout: 10000, // 10s timeout
  },
  //  Add global fetch config
  global: {
    headers: {
      'X-Client-Info': 'supabase-js-react-native',
    },
    fetch: (...args) => {
      //  Only log in development
      const isDev = typeof __DEV__ !== 'undefined' && __DEV__;
      if (isDev) {
        // Log only the endpoint, not full URL with params
        const url = new URL(args[0]);
        console.log(' API:', url.pathname);
      }
      return fetch(...args).catch(error => {
        console.error(' Fetch error:', error);
        throw error;
      });
    }
  },
})

// Tells Supabase Auth to continuously refresh the session automatically
// if the app is in the foreground. When this is added, you will continue
// to receive `onAuthStateChange` events with the `TOKEN_REFRESHED` or
// `SIGNED_OUT` event if the user's session is terminated. This should
// only be registered once.
AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh()
  } else {
    supabase.auth.stopAutoRefresh()
  }
})