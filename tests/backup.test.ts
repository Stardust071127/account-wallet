import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  BackupError,
  encryptBackup,
  mergeDatabases,
  parseBackup,
  sanitizeDatabase,
  toPlainBackup,
} from '../src/model/backup';
import { reduce } from '../src/model/reducer';
import { emptyDatabase, type Database } from '../src/model/types';
import { loadDatabase, saveDatabase } from '../src/store/persist';

function sample(): Database {
  let db = emptyDatabase();
  db = reduce(db, {
    type: 'identity/add',
    id: 'p1',
    input: { kind: 'phone', value: '13812345678', color: 'ocean', status: 'active' },
  });
  db = reduce(db, { type: 'site/add', id: 'c1', input: { name: '我的论坛', category: 'other' } });
  db = reduce(db, {
    type: 'binding/add',
    inputs: [
      { identityId: 'p1', siteId: 'p:wechat', relation: 'login' },
      { identityId: 'p1', siteId: 'c1', relation: 'login', accountName: 'me' },
    ],
  });
  return db;
}

describe('sanitize', () => {
  it('drops broken records and dangling references', () => {
    const db = sanitizeDatabase({
      identities: [
        { id: 'a', kind: 'phone', value: '13800000000' },
        { id: 'b', kind: 'phone', value: '138 0000 0000' }, // 重复
        { id: 'c', kind: 'fax', value: '123' }, // 未知类型
        null,
      ],
      sites: [{ id: 'p:wechat', name: '冒充内置' }],
      bindings: [
        { identityId: 'a', siteId: 'p:qq', relation: 'weird' },
        { identityId: 'zzz', siteId: 'p:qq' },
        { identityId: 'a', siteId: 'not-exist' },
      ],
      settings: { theme: 'neon', remindDays: 9999 },
    });
    expect(db.identities.map((i) => i.id)).toEqual(['a']);
    expect(db.sites).toEqual([]);
    expect(db.bindings).toHaveLength(1);
    expect(db.bindings[0].relation).toBe('login');
    expect(db.settings).toEqual({ theme: 'system', privacy: false, remindDays: 365 });
  });
});

describe('backup round trip', () => {
  it('exports and imports plain JSON', async () => {
    const db = sample();
    const text = JSON.stringify(toPlainBackup(db));
    expect(await parseBackup(text)).toEqual(db);
  });

  it('encrypts and decrypts with a password', async () => {
    const db = sample();
    const enc = await encryptBackup(db, 'correct horse');
    const text = JSON.stringify(enc);
    expect(text).not.toContain('13812345678');
    await expect(parseBackup(text)).rejects.toThrow(BackupError);
    await expect(parseBackup(text, 'wrong password')).rejects.toThrow('密码不对');
    expect(await parseBackup(text, 'correct horse')).toEqual(db);
  });

  it('rejects garbage', async () => {
    await expect(parseBackup('not json')).rejects.toThrow(BackupError);
    await expect(parseBackup('{"hello":1}')).rejects.toThrow('无法识别');
  });
});

describe('merge', () => {
  it('merges identities by number (ignoring +86 and separators) and keeps local data', () => {
    const local = sample();
    let other = emptyDatabase();
    other = reduce(other, {
      type: 'identity/add',
      id: 'x1',
      input: { kind: 'phone', value: '+86 138-1234-5678', color: 'rose', status: 'active' },
    });
    other = reduce(other, {
      type: 'identity/add',
      id: 'x2',
      input: { kind: 'email', value: 'new@example.com', color: 'rose', status: 'active' },
    });
    other = reduce(other, { type: 'site/add', id: 'c9', input: { name: '我的论坛', category: 'other' } });
    other = reduce(other, {
      type: 'binding/add',
      inputs: [
        { identityId: 'x1', siteId: 'p:wechat', relation: 'login' }, // 本地已有
        { identityId: 'x1', siteId: 'p:jd', relation: 'login' }, // 新
        { identityId: 'x1', siteId: 'c9', relation: 'login', accountName: 'ME' }, // 同名网站、同账号 → 已有
        { identityId: 'x2', siteId: 'p:github', relation: 'login' },
      ],
    });
    const merged = mergeDatabases(local, other);
    expect(merged.identities.map((i) => i.value)).toEqual(['13812345678', 'new@example.com']);
    expect(merged.identities[0].color).toBe('ocean'); // 保留本地
    expect(merged.sites.map((s) => s.id)).toEqual(['c1']);
    const pairs = merged.bindings.map((b) => `${b.identityId}:${b.siteId}`).sort();
    expect(pairs).toEqual(['p1:c1', 'p1:p:jd', 'p1:p:wechat', 'x2:p:github']);
  });
});

describe('persist', () => {
  it('saves and loads from IndexedDB', async () => {
    const db = sample();
    await saveDatabase(db);
    expect(await loadDatabase()).toEqual(db);
  });
});
