import { useSyncExternalStore } from 'react';
import { isUndoable, reduce, type Action } from '../model/reducer';
import { emptyDatabase, type Database } from '../model/types';
import { clearDatabase, loadDatabase, saveDatabase } from './persist';

// 一个极简的全局 store：状态 = 整个数据库；带撤销历史和防抖持久化。

type Listener = () => void;
const HISTORY_LIMIT = 30;

class Store {
  db: Database = emptyDatabase();
  loaded = false;
  private history: Database[] = [];
  private listeners = new Set<Listener>();
  private saveTimer: ReturnType<typeof setTimeout> | undefined;

  async init() {
    this.db = await loadDatabase();
    this.loaded = true;
    this.emit();
    if (typeof window !== 'undefined') {
      // 页面隐藏 / 关闭前立即写盘
      const flush = () => this.flush();
      window.addEventListener('pagehide', flush);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flush();
      });
    }
  }

  /** 失败时（如号码重复）抛出异常，状态不变 */
  dispatch = (action: Action) => {
    const next = reduce(this.db, action);
    if (next === this.db) return;
    if (isUndoable(action)) {
      this.history.push(this.db);
      if (this.history.length > HISTORY_LIMIT) this.history.shift();
    }
    this.db = next;
    this.emit();
    this.scheduleSave();
  };

  canUndo() {
    return this.history.length > 0;
  }

  undo = () => {
    const prev = this.history.pop();
    if (!prev) return false;
    // 撤销不应该把主题、隐私模式这类偏好也回退
    this.db = { ...prev, settings: this.db.settings };
    this.emit();
    this.scheduleSave();
    return true;
  };

  async reset() {
    this.history = [];
    this.db = emptyDatabase();
    await clearDatabase();
    this.emit();
  }

  subscribe = (fn: Listener) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private emit() {
    for (const fn of this.listeners) fn();
  }

  private scheduleSave() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), 250);
  }

  private flush() {
    if (!this.loaded) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    void saveDatabase(this.db);
  }
}

export const store = new Store();

export function useDb(): Database {
  return useSyncExternalStore(store.subscribe, () => store.db);
}

export function useLoaded(): boolean {
  return useSyncExternalStore(store.subscribe, () => store.loaded);
}
