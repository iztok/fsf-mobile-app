import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import { api } from './api';
import { workSessionService } from './work-session';
import { TimeLog } from '@/types';

class SyncService {
  private isOnline: boolean = true;
  private isSyncing: boolean = false;
  private unsubscribe: (() => void) | null = null;
  private retryTimeouts: NodeJS.Timeout[] = [];

  /**
   * Start listening to network changes.
   */
  startListening(): void {
    // Small delay before starting to listen to avoid race conditions on app startup
    setTimeout(() => {
      this.unsubscribe = NetInfo.addEventListener((state: NetInfoState) => {
        const wasOffline = !this.isOnline;
        this.isOnline = state.isConnected ?? false;

        // If we just came online, try to sync
        if (wasOffline && this.isOnline) {
          this.syncPendingTimeLogs();
        }
      });

      // Get initial state
      NetInfo.fetch().then((state) => {
        this.isOnline = state.isConnected ?? false;
      });
    }, 500);
  }

  /**
   * Stop listening to network changes.
   */
  stopListening(): void {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }

    // Clear any pending retries
    this.retryTimeouts.forEach((timeout) => clearTimeout(timeout));
    this.retryTimeouts = [];
  }

  /**
   * Check if the device is currently online.
   */
  getIsOnline(): boolean {
    return this.isOnline;
  }

  /**
   * Sync all pending time logs to the server.
   */
  async syncPendingTimeLogs(): Promise<{
    success: boolean;
    synced: number;
    failed: number;
  }> {
    if (this.isSyncing) {
      return { success: false, synced: 0, failed: 0 };
    }

    if (!this.isOnline) {
      return { success: false, synced: 0, failed: 0 };
    }

    this.isSyncing = true;

    try {
      const unsyncedLogs = await workSessionService.getUnsyncedTimeLogs();

      if (unsyncedLogs.length === 0) {
        return { success: true, synced: 0, failed: 0 };
      }

      // Transform logs for API
      const logsToSync = unsyncedLogs.map((log) => ({
        id: log.id,
        plan_id: log.plan_id,
        started_at: log.started_at,
        ended_at: log.ended_at,
        type: log.type,
      }));

      const result = await api.syncTimeLogs(logsToSync);

      // Mark successfully synced logs
      const syncedIds = result.results
        .filter(
          (r: { id: string; status: string }) =>
            r.status === 'created' || r.status === 'updated'
        )
        .map((r: { id: string }) => r.id);

      if (syncedIds.length > 0) {
        await workSessionService.markTimeLogsSynced(syncedIds);
      }

      return {
        success: true,
        synced: syncedIds.length,
        failed: unsyncedLogs.length - syncedIds.length,
      };
    } catch (error) {
      console.error('Failed to sync time logs:', error);

      // Schedule retry with exponential backoff
      this.scheduleRetry();

      return { success: false, synced: 0, failed: 0 };
    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Sync a single time log immediately.
   */
  async syncTimeLog(
    log: TimeLog
  ): Promise<{ success: boolean; error?: string }> {
    if (!this.isOnline) {
      return { success: false, error: 'Offline' };
    }

    try {
      await api.createTimeLog({
        id: log.id,
        plan_id: log.plan_id,
        started_at: log.started_at,
        ended_at: log.ended_at,
        type: log.type,
      });

      await workSessionService.markTimeLogsSynced([log.id]);
      return { success: true };
    } catch (error) {
      console.error('Failed to sync time log:', error);
      return { success: false, error: 'Sync failed' };
    }
  }

  /**
   * Update a time log on the server (e.g., when ending it).
   */
  async updateTimeLog(
    id: string,
    endedAt: string
  ): Promise<{ success: boolean }> {
    if (!this.isOnline) {
      return { success: false };
    }

    try {
      await api.updateTimeLog(id, { ended_at: endedAt });
      return { success: true };
    } catch (error) {
      console.error('Failed to update time log:', error);
      return { success: false };
    }
  }

  private retryCount = 0;
  private maxRetries = 5;

  private scheduleRetry(): void {
    if (this.retryCount >= this.maxRetries) {
      this.retryCount = 0;
      return;
    }

    const delay = Math.min(1000 * Math.pow(2, this.retryCount), 30000);
    this.retryCount++;

    const timeout = setTimeout(() => {
      if (this.isOnline) {
        this.syncPendingTimeLogs().then((result) => {
          if (result.success) {
            this.retryCount = 0;
          }
        });
      }
    }, delay);

    this.retryTimeouts.push(timeout);
  }
}

export const syncService = new SyncService();
