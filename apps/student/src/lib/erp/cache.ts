// On-device cache of raw ERP responses (SQLite). Screens always render from here; network refresh
// happens behind them, and a failed refresh never deletes what is already stored.
import * as SQLite from 'expo-sqlite';

let db: SQLite.SQLiteDatabase | null = null;

async function open(): Promise<SQLite.SQLiteDatabase> {
  if (db) return db;
  db = await SQLite.openDatabaseAsync('geu-trace.db');
  await db.execAsync(
    'CREATE TABLE IF NOT EXISTS erp_cache (key TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL, fetched_at TEXT NOT NULL)',
  );
  return db;
}

export interface Cached<T> {
  value: T;
  fetchedAt: string;
}

export async function readCache<T>(key: string): Promise<Cached<T> | null> {
  const d = await open();
  const row = await d.getFirstAsync<{ json: string; fetched_at: string }>(
    'SELECT json, fetched_at FROM erp_cache WHERE key = ?',
    key,
  );
  if (!row) return null;
  try {
    return { value: JSON.parse(row.json) as T, fetchedAt: row.fetched_at };
  } catch {
    return null;
  }
}

export async function writeCache(key: string, value: unknown, fetchedAt = new Date().toISOString()) {
  const d = await open();
  await d.runAsync(
    'INSERT OR REPLACE INTO erp_cache (key, json, fetched_at) VALUES (?, ?, ?)',
    key,
    JSON.stringify(value),
    fetchedAt,
  );
}

export async function clearCache() {
  const d = await open();
  await d.runAsync('DELETE FROM erp_cache');
}
