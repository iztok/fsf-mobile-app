import * as SQLite from 'expo-sqlite';
import { WorkSession, TimeLog, ReportDraft, Geolocation } from '@/types';
import 'react-native-get-random-values';
import { v4 as uuidv4 } from 'uuid';

const DB_NAME = 'fsf_work_session.db';

let globalDb: SQLite.SQLiteDatabase | null = null;
let initPromise: Promise<SQLite.SQLiteDatabase> | null = null;

// Simple operation queue to serialize all database operations
let operationQueue: Promise<unknown> = Promise.resolve();

async function withDbLock<T>(operation: () => Promise<T>): Promise<T> {
  const previousOperation = operationQueue;
  let resolve: (value: T) => void;
  let reject: (error: unknown) => void;

  const currentOperation = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  operationQueue = currentOperation.catch(() => {});

  try {
    await previousOperation;
    const result = await operation();
    resolve!(result);
    return result;
  } catch (error) {
    reject!(error);
    throw error;
  }
}

async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (globalDb) return globalDb;

  if (!initPromise) {
    initPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);

      // Run PRAGMA statements individually
      await db.runAsync('PRAGMA journal_mode = WAL');
      await db.runAsync('PRAGMA busy_timeout = 5000');

      // Create tables individually
      await db.runAsync(`
        CREATE TABLE IF NOT EXISTS work_session (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          plan_id TEXT NOT NULL,
          project_name TEXT NOT NULL,
          location_name TEXT NOT NULL,
          started_at TEXT NOT NULL,
          current_time_log_id TEXT,
          is_paused INTEGER DEFAULT 0,
          report_draft TEXT DEFAULT '{}'
        )
      `);

      await db.runAsync(`
        CREATE TABLE IF NOT EXISTS time_logs (
          id TEXT PRIMARY KEY,
          plan_id TEXT NOT NULL,
          started_at TEXT NOT NULL,
          ended_at TEXT,
          duration_seconds INTEGER,
          type TEXT NOT NULL DEFAULT 'work',
          synced INTEGER DEFAULT 0
        )
      `);

      globalDb = db;
      return db;
    })();
  }

  return initPromise;
}

async function closeDatabase(): Promise<void> {
  if (globalDb) {
    try {
      await globalDb.closeAsync();
    } catch {
      // Ignore
    }
  }
  globalDb = null;
  initPromise = null;
}

class WorkSessionService {
  async initialize(): Promise<void> {
    await getDatabase();
  }

  async resetConnection(): Promise<void> {
    await closeDatabase();
  }

  async deleteDatabase(): Promise<void> {
    await closeDatabase();
    try {
      await SQLite.deleteDatabaseAsync(DB_NAME);
    } catch {
      // Ignore - database might not exist
    }
  }

  private async _getActiveSessionInternal(db: SQLite.SQLiteDatabase): Promise<WorkSession | null> {
    const session = await db.getFirstAsync<{
      plan_id: string;
      project_name: string;
      location_name: string;
      started_at: string;
      current_time_log_id: string | null;
      is_paused: number;
      report_draft: string;
    }>('SELECT * FROM work_session WHERE id = 1');

    if (!session) return null;

    const timeLogs = await db.getAllAsync<{
      id: string;
      plan_id: string;
      started_at: string;
      ended_at: string | null;
      duration_seconds: number | null;
      type: string;
      synced: number;
    }>('SELECT * FROM time_logs WHERE plan_id = ? ORDER BY started_at', [
      session.plan_id,
    ]);

    const reportDraft: ReportDraft = JSON.parse(session.report_draft || '{}');

    return {
      planId: session.plan_id,
      projectName: session.project_name,
      locationName: session.location_name,
      startedAt: session.started_at,
      currentTimeLogId: session.current_time_log_id,
      isPaused: session.is_paused === 1,
      timeLogs: timeLogs.map((log) => ({
        id: log.id,
        plan_id: log.plan_id,
        started_at: log.started_at,
        ended_at: log.ended_at,
        duration_seconds: log.duration_seconds,
        type: log.type as 'work' | 'break',
        synced: log.synced === 1,
      })),
      reportDraft: {
        notes: reportDraft.notes || '',
        imageUris: reportDraft.imageUris || [],
        geolocation: reportDraft.geolocation || null,
      },
    };
  }

  async getActiveSession(): Promise<WorkSession | null> {
    return withDbLock(async () => {
      const db = await getDatabase();
      return this._getActiveSessionInternal(db);
    });
  }

  async startSession(
    planId: string,
    projectName: string,
    locationName: string
  ): Promise<WorkSession> {
    return withDbLock(async () => {
      const db = await getDatabase();

      const now = new Date().toISOString();
      const timeLogId = uuidv4();

      // Clear any existing session
      await db.runAsync('DELETE FROM work_session');
      await db.runAsync('DELETE FROM time_logs');

      // Create new session
      await db.runAsync(
        `INSERT INTO work_session (id, plan_id, project_name, location_name, started_at, current_time_log_id, is_paused)
         VALUES (1, ?, ?, ?, ?, ?, 0)`,
        [planId, projectName, locationName, now, timeLogId]
      );

      // Create first time log
      await db.runAsync(
        `INSERT INTO time_logs (id, plan_id, started_at, type, synced)
         VALUES (?, ?, ?, 'work', 0)`,
        [timeLogId, planId, now]
      );

      return {
        planId,
        projectName,
        locationName,
        startedAt: now,
        currentTimeLogId: timeLogId,
        isPaused: false,
        timeLogs: [
          {
            id: timeLogId,
            plan_id: planId,
            started_at: now,
            ended_at: null,
            duration_seconds: null,
            type: 'work',
            synced: false,
          },
        ],
        reportDraft: {
          notes: '',
          imageUris: [],
          geolocation: null,
        },
      };
    });
  }

  async pauseSession(): Promise<TimeLog | null> {
    return withDbLock(async () => {
      const db = await getDatabase();

      const session = await this._getActiveSessionInternal(db);
      if (!session || session.isPaused || !session.currentTimeLogId) return null;

      const now = new Date().toISOString();
      const currentLog = session.timeLogs.find(
        (log) => log.id === session.currentTimeLogId
      );

      if (currentLog) {
        const durationSeconds = Math.floor(
          (new Date(now).getTime() - new Date(currentLog.started_at).getTime()) /
            1000
        );

        // End current work log
        await db.runAsync(
          `UPDATE time_logs SET ended_at = ?, duration_seconds = ? WHERE id = ?`,
          [now, durationSeconds, session.currentTimeLogId]
        );

        // Update session to paused
        await db.runAsync(
          `UPDATE work_session SET is_paused = 1, current_time_log_id = NULL WHERE id = 1`
        );

        return {
          ...currentLog,
          ended_at: now,
          duration_seconds: durationSeconds,
        };
      }

      return null;
    });
  }

  async resumeSession(): Promise<TimeLog | null> {
    return withDbLock(async () => {
      const db = await getDatabase();

      const session = await this._getActiveSessionInternal(db);
      if (!session || !session.isPaused) return null;

      const now = new Date().toISOString();
      const timeLogId = uuidv4();

      // Create new work time log
      await db.runAsync(
        `INSERT INTO time_logs (id, plan_id, started_at, type, synced)
         VALUES (?, ?, ?, 'work', 0)`,
        [timeLogId, session.planId, now]
      );

      // Update session
      await db.runAsync(
        `UPDATE work_session SET is_paused = 0, current_time_log_id = ? WHERE id = 1`,
        [timeLogId]
      );

      return {
        id: timeLogId,
        plan_id: session.planId,
        started_at: now,
        ended_at: null,
        duration_seconds: null,
        type: 'work',
        synced: false,
      };
    });
  }

  async updateReportDraft(draft: Partial<ReportDraft>): Promise<void> {
    return withDbLock(async () => {
      const db = await getDatabase();

      const session = await this._getActiveSessionInternal(db);
      if (!session) return;

      const updatedDraft: ReportDraft = {
        ...session.reportDraft,
        ...draft,
      };

      await db.runAsync(
        `UPDATE work_session SET report_draft = ? WHERE id = 1`,
        [JSON.stringify(updatedDraft)]
      );
    });
  }

  async addImageUri(uri: string): Promise<void> {
    return withDbLock(async () => {
      const db = await getDatabase();

      const session = await this._getActiveSessionInternal(db);
      if (!session) return;

      const imageUris = [...session.reportDraft.imageUris, uri];
      const updatedDraft: ReportDraft = {
        ...session.reportDraft,
        imageUris,
      };

      await db.runAsync(
        `UPDATE work_session SET report_draft = ? WHERE id = 1`,
        [JSON.stringify(updatedDraft)]
      );
    });
  }

  async removeImageUri(uri: string): Promise<void> {
    return withDbLock(async () => {
      const db = await getDatabase();

      const session = await this._getActiveSessionInternal(db);
      if (!session) return;

      const imageUris = session.reportDraft.imageUris.filter((u) => u !== uri);
      const updatedDraft: ReportDraft = {
        ...session.reportDraft,
        imageUris,
      };

      await db.runAsync(
        `UPDATE work_session SET report_draft = ? WHERE id = 1`,
        [JSON.stringify(updatedDraft)]
      );
    });
  }

  async setGeolocation(geolocation: Geolocation): Promise<void> {
    await this.updateReportDraft({ geolocation });
  }

  async getUnsyncedTimeLogs(): Promise<TimeLog[]> {
    return withDbLock(async () => {
      const db = await getDatabase();

      const logs = await db.getAllAsync<{
        id: string;
        plan_id: string;
        started_at: string;
        ended_at: string | null;
        duration_seconds: number | null;
        type: string;
        synced: number;
      }>('SELECT * FROM time_logs WHERE synced = 0 ORDER BY started_at');

      return logs.map((log) => ({
        id: log.id,
        plan_id: log.plan_id,
        started_at: log.started_at,
        ended_at: log.ended_at,
        duration_seconds: log.duration_seconds,
        type: log.type as 'work' | 'break',
        synced: false,
      }));
    });
  }

  async markTimeLogsSynced(ids: string[]): Promise<void> {
    if (ids.length === 0) return;

    return withDbLock(async () => {
      const db = await getDatabase();

      const placeholders = ids.map(() => '?').join(',');
      await db.runAsync(
        `UPDATE time_logs SET synced = 1 WHERE id IN (${placeholders})`,
        ids
      );
    });
  }

  async endCurrentTimeLog(): Promise<TimeLog | null> {
    return withDbLock(async () => {
      const db = await getDatabase();

      const session = await this._getActiveSessionInternal(db);
      if (!session || !session.currentTimeLogId) return null;

      const now = new Date().toISOString();
      const currentLog = session.timeLogs.find(
        (log) => log.id === session.currentTimeLogId
      );

      if (currentLog && !currentLog.ended_at) {
        const durationSeconds = Math.floor(
          (new Date(now).getTime() - new Date(currentLog.started_at).getTime()) /
            1000
        );

        await db.runAsync(
          `UPDATE time_logs SET ended_at = ?, duration_seconds = ? WHERE id = ?`,
          [now, durationSeconds, session.currentTimeLogId]
        );

        return {
          ...currentLog,
          ended_at: now,
          duration_seconds: durationSeconds,
        };
      }

      return null;
    });
  }

  async getAllTimeLogs(): Promise<TimeLog[]> {
    return withDbLock(async () => {
      const db = await getDatabase();

      const session = await this._getActiveSessionInternal(db);
      return session?.timeLogs || [];
    });
  }

  async clearSession(): Promise<void> {
    return withDbLock(async () => {
      const db = await getDatabase();

      await db.runAsync('DELETE FROM work_session');
      await db.runAsync('DELETE FROM time_logs');
    });
  }

  /**
   * Calculate total elapsed work time in seconds.
   */
  calculateTotalWorkSeconds(session: WorkSession): number {
    let total = 0;

    for (const log of session.timeLogs) {
      if (log.type !== 'work') continue;

      if (log.duration_seconds !== null) {
        total += log.duration_seconds;
      } else if (log.ended_at === null) {
        // Currently running
        total += Math.floor(
          (Date.now() - new Date(log.started_at).getTime()) / 1000
        );
      }
    }

    return total;
  }

  /**
   * Format seconds as HH:MM:SS.
   */
  formatDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    return [hours, minutes, secs]
      .map((v) => v.toString().padStart(2, '0'))
      .join(':');
  }
}

export const workSessionService = new WorkSessionService();
