import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { FleetAlert } from '../domain/types';

/** Foreground pushes are shown as banners too. */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/**
 * Registers this device for push alerts (admins only) and returns the Expo push token,
 * or null when it is not possible (simulator, permission denied, Expo Go limitations).
 * The caller sends the token to the backend, which pushes alerts through the Expo Push service.
 */
export async function registerForPush(): Promise<string | null> {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('alerts', {
        name: 'Alertas de flota',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#38bdf8',
      });
    }
    if (!Device.isDevice) return null; // push needs a physical device

    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return null;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const token = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    return token.data;
  } catch {
    return null;
  }
}

/** Fallback used when remote push is unavailable: raise a local notification for a live alert frame. */
export async function notifyLocally(alert: FleetAlert): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `${alert.severity === 'CRITICAL' ? 'CRÍTICA' : 'ADVERTENCIA'} · ${alert.deviceName}`,
        body: alert.message,
        sound: 'default',
        data: { ref: alert.ref, alertId: alert.id },
      },
      trigger: null,
    });
  } catch {
    /* notifications unavailable */
  }
}
