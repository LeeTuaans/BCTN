import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from '../lib/supabase';

// Configure how notifications are handled when app is in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

/**
 * Register for push notifications and get Expo Push Token
 * @returns {Promise<string|null>} Expo Push Token or null if failed
 */
export async function registerForPushNotificationsAsync() {
  let token = null;

  // Push notifications only work on physical devices
  if (!Device.isDevice) {
    console.log('Push notifications require a physical device');
    return null;
  }

  // Check/request permissions
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    console.log('Failed to get push notification permissions');
    return null;
  }

  try {
    // Get Expo Push Token
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    
    if (!projectId) {
      console.log('No projectId found in app config');
      return null;
    }

    const pushTokenResponse = await Notifications.getExpoPushTokenAsync({
      projectId,
    });
    
    token = pushTokenResponse.data;
    console.log('Expo Push Token:', token);

  } catch (error) {
    console.log('Error getting push token:', error);
    return null;
  }

  // Android specific channel setup
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#00C26F',
    });
  }

  return token;
}

/**
 * Save push token to user profile in Supabase
 * @param {string} userId - User ID
 * @param {string} pushToken - Expo Push Token
 */
export async function savePushToken(userId, pushToken) {
  if (!userId || !pushToken) return;

  try {
    const { error } = await supabase
      .from('users')
      .update({ push_token: pushToken })
      .eq('id', userId);

    if (error) {
      console.log('Error saving push token:', error);
    } else {
      console.log('Push token saved successfully');
    }
  } catch (error) {
    console.log('Error saving push token:', error);
  }
}

/**
 * Remove push token when user logs out
 * @param {string} userId - User ID
 */
export async function removePushToken(userId) {
  if (!userId) return;

  try {
    const { error } = await supabase
      .from('users')
      .update({ push_token: null })
      .eq('id', userId);

    if (error) {
      console.log('Error removing push token:', error);
    }
  } catch (error) {
    console.log('Error removing push token:', error);
  }
}

/**
 * Send push notification via Expo Push API
 * This is typically done server-side (Supabase Edge Function)
 * But can be used for testing
 */
export async function sendPushNotification(expoPushToken, title, body, data = {}) {
  const message = {
    to: expoPushToken,
    sound: 'default',
    title,
    body,
    data,
  };

  try {
    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(message),
    });

    const result = await response.json();
    console.log('Push notification sent:', result);
    return result;
  } catch (error) {
    console.log('Error sending push notification:', error);
    return null;
  }
}

/**
 * Add notification response listener (when user taps notification)
 * @param {Function} callback - Callback function with notification response
 * @returns {Object} Subscription object
 */
export function addNotificationResponseListener(callback) {
  return Notifications.addNotificationResponseReceivedListener(callback);
}

/**
 * Add notification received listener (when notification arrives)
 * @param {Function} callback - Callback function with notification
 * @returns {Object} Subscription object
 */
export function addNotificationReceivedListener(callback) {
  return Notifications.addNotificationReceivedListener(callback);
}

/**
 * Get last notification response (if app was opened from notification)
 * @returns {Promise<Object|null>} Last notification response
 */
export async function getLastNotificationResponse() {
  return await Notifications.getLastNotificationResponseAsync();
}

/**
 * Set badge count on app icon
 * @param {number} count - Badge count
 */
export async function setBadgeCount(count) {
  try {
    await Notifications.setBadgeCountAsync(count);
  } catch (error) {
    console.log('Error setting badge count:', error);
  }
}
