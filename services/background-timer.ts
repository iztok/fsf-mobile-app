import { Platform } from 'react-native';
import { workSessionService } from './work-session';

const NOTIFICATION_ID = 'work-timer-notification';

// Notification module - loaded dynamically to handle Expo Go limitations
let Notifications: typeof import('expo-notifications') | null = null;
let notificationsAvailable = false;

// Try to load notifications module
async function loadNotifications(): Promise<boolean> {
  if (Notifications !== null) {
    return notificationsAvailable;
  }

  try {
    Notifications = await import('expo-notifications');

    // Configure notification handler
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: false,
        shouldPlaySound: false,
        shouldSetBadge: false,
        shouldShowBanner: false,
        shouldShowList: false,
      }),
    });

    notificationsAvailable = true;
    return true;
  } catch (error) {
    console.warn('expo-notifications not available (running in Expo Go?):', error);
    notificationsAvailable = false;
    return false;
  }
}

class BackgroundTimerService {
  private notificationId: string | null = null;
  private updateInterval: NodeJS.Timeout | null = null;

  /**
   * Request notification permissions.
   */
  async requestPermissions(): Promise<boolean> {
    const available = await loadNotifications();
    if (!available || !Notifications) {
      return false;
    }

    try {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();

      if (existingStatus === 'granted') {
        return true;
      }

      const { status } = await Notifications.requestPermissionsAsync();
      return status === 'granted';
    } catch (error) {
      console.warn('Failed to request notification permissions:', error);
      return false;
    }
  }

  /**
   * Start the persistent notification timer.
   */
  async startNotification(projectName: string): Promise<void> {
    const hasPermission = await this.requestPermissions();
    if (!hasPermission || !Notifications) {
      console.warn('Notification permission not granted or not available');
      return;
    }

    try {
      // Create notification channel for Android
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('work-timer', {
          name: 'Work Timer',
          importance: Notifications.AndroidImportance.LOW,
          vibrationPattern: [],
          enableVibrate: false,
          lockscreenVisibility:
            Notifications.AndroidNotificationVisibility.PUBLIC,
        });
      }

      // Start the notification with initial content
      await this.updateNotification(projectName, '00:00:00');

      // Start interval to update notification
      this.startUpdateInterval(projectName);
    } catch (error) {
      console.warn('Failed to start notification:', error);
    }
  }

  /**
   * Update the notification content.
   */
  async updateNotification(
    projectName: string,
    duration: string
  ): Promise<void> {
    if (!notificationsAvailable || !Notifications) {
      return;
    }

    try {
      // Cancel existing notification first
      if (this.notificationId) {
        await Notifications.dismissNotificationAsync(this.notificationId);
      }

      this.notificationId = await Notifications.scheduleNotificationAsync({
        identifier: NOTIFICATION_ID,
        content: {
          title: `Working on ${projectName}`,
          body: `Time: ${duration}`,
          data: { type: 'work-timer' },
          sticky: true,
          autoDismiss: false,
          ...(Platform.OS === 'android' && {
            categoryIdentifier: 'work-timer',
          }),
        },
        trigger: null, // Show immediately
      });
    } catch (error) {
      console.warn('Failed to update notification:', error);
    }
  }

  /**
   * Start the interval that updates the notification.
   */
  private startUpdateInterval(projectName: string): void {
    // Clear any existing interval
    this.stopUpdateInterval();

    // Update every second (only if notifications are available)
    if (!notificationsAvailable) {
      return;
    }

    this.updateInterval = setInterval(async () => {
      const session = await workSessionService.getActiveSession();

      if (!session) {
        this.stopNotification();
        return;
      }

      if (!session.isPaused) {
        const totalSeconds = workSessionService.calculateTotalWorkSeconds(session);
        const duration = workSessionService.formatDuration(totalSeconds);
        await this.updateNotification(projectName, duration);
      }
    }, 1000);
  }

  /**
   * Stop the update interval.
   */
  private stopUpdateInterval(): void {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
    }
  }

  /**
   * Stop and dismiss the notification.
   */
  async stopNotification(): Promise<void> {
    this.stopUpdateInterval();

    if (!notificationsAvailable || !Notifications) {
      return;
    }

    try {
      if (this.notificationId) {
        await Notifications.dismissNotificationAsync(this.notificationId);
        this.notificationId = null;
      }

      // Also dismiss by identifier in case it was recreated
      await Notifications.dismissNotificationAsync(NOTIFICATION_ID);
    } catch (error) {
      console.warn('Failed to stop notification:', error);
    }
  }

  /**
   * Update notification to show paused state.
   */
  async showPausedNotification(
    projectName: string,
    duration: string
  ): Promise<void> {
    this.stopUpdateInterval();

    if (!notificationsAvailable || !Notifications) {
      return;
    }

    try {
      if (this.notificationId) {
        await Notifications.dismissNotificationAsync(this.notificationId);
      }

      this.notificationId = await Notifications.scheduleNotificationAsync({
        identifier: NOTIFICATION_ID,
        content: {
          title: `${projectName} - Paused`,
          body: `Time: ${duration}`,
          data: { type: 'work-timer', paused: true },
          sticky: true,
          autoDismiss: false,
        },
        trigger: null,
      });
    } catch (error) {
      console.warn('Failed to show paused notification:', error);
    }
  }

  /**
   * Resume notification updates after pause.
   */
  async resumeNotification(projectName: string): Promise<void> {
    if (!notificationsAvailable) {
      return;
    }
    this.startUpdateInterval(projectName);
  }

  /**
   * Check if there's an active work notification.
   */
  async hasActiveNotification(): Promise<boolean> {
    if (!notificationsAvailable || !Notifications) {
      return false;
    }

    try {
      const notifications = await Notifications.getPresentedNotificationsAsync();
      return notifications.some((n) => n.request.identifier === NOTIFICATION_ID);
    } catch (error) {
      return false;
    }
  }

  /**
   * Check if notifications are available (not in Expo Go).
   */
  isAvailable(): boolean {
    return notificationsAvailable;
  }
}

export const backgroundTimerService = new BackgroundTimerService();
