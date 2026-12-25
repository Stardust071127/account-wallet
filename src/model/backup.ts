import { normalizeIdentityValue, uid } from './format';
import { PRESET_MAP } from './presets';
import {
  CARD_COLORS,
  CATEGORY_LABEL,
  DEFAULT_SETTINGS,
  RELATION_LABEL,
  SCHEMA_VERSION,
  STATUS_LABEL,
  type Binding,
  type Category,
  type Database,
  type Identity,
  type Relation,
  type Site,
} from './types';

export const APP_ID = 'account-wallet';

export interface PlainBackup {
  app: typeof APP_ID;
  schema: number;
  exportedAt: string;
  data: Database;
}

export interface EncryptedBackup {
  app: typeof APP_ID;
  schema: number;
  exportedAt: string;
  enc: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

export class BackupError extends Error {}

// ———————————————————— 数据清洗 ————————————————————
// 导入的文件不可信：逐字段检查类型，丢掉不认识的字段和坏数据。

const str = (v: unknown, max = 500): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T =>
  options.includes(v as T) ? (v as T) : fallback;

const CATEGORIES = Object.keys(CATEGORY_LABEL) as Category[];
const RELATIONS = Object.keys(RELATION_LABEL) as Relation[];
const STATUSES = Object.keys(STATUS_LABEL) as Identity['status'][];

export function sanitizeDatabase(raw: unknown): Database {
  if (!raw || typeof raw !== 'object') throw new BackupError('文件内容不是有效的数据');
  const r = raw as Record<string, unknown>;
  const now = Date.now();

  const identities: Identity[] = [];
  const seenIdentity = new Set<string>();
  for (const [index, item] of (Array.isArray(r.identities) ? r.identities : []).entries()) {
    if (!item || typeof item !== 'object') continue;
    const i = item as Record<string, unknown>;
    const kind = i.kind === 'phone' ? 'phone' : i.kind === 'email' ? 'email' : undefined;
    const value = str(i.value, 200);
    if (!kind || !value) continue;
    const key = `${kind}|${normalizeIdentityValue(kind, value)}`;
    if (seenIdentity.has(key)) continue;
    seenIdentity.add(key);
    identities.push({
      id: str(i.id, 100) ?? uid(),
      kind,
      value,
      label: str(i.label, 50),
      color: typeof i.color === 'string' && i.color in CARD_COLORS ? i.color : 'ocean',
      status: oneOf(i.status, STATUSES, 'active'),
      carrier: str(i.carrier, 30),
      region: str(i.region, 30),
      simType: i.simType === 'esim' ? 'esim' : i.simType === 'physical' ? 'physical' : undefined,
      monthlyFee: num(i.monthlyFee),
      renewDate: typeof i.renewDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(i.renewDate) ? i.renewDate : undefined,
      note: str(i.note, 1000),
      order: num(i.order) ?? index,
      createdAt: num(i.createdAt) ?? now,
      updatedAt: num(i.updatedAt) ?? now,
    });
  }

  const sites: Site[] = [];
  for (const item of Array.isArray(r.sites) ? r.sites : []) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Record<string, unknown>;
    const id = str(s.id, 100);
    const name = str(s.name, 60);
    if (!id || !name || PRESET_MAP.has(id) || sites.some((x) => x.id === id)) continue;
    sites.push({
      id,
      name,
      domain: str(s.domain, 200),
      category: oneOf(s.category, CATEGORIES, 'other'),
      color: typeof s.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(s.color) ? s.color : undefined,
    });
  }

  const identityIds = new Set(identities.map((i) => i.id));
  const siteIds = new Set([...PRESET_MAP.keys(), ...sites.map((s) => s.id)]);
  const bindings: Binding[] = [];
  for (const item of Array.isArray(r.bindings) ? r.bindings : []) {
    if (!item || typeof item !== 'object') continue;
    const b = item as Record<string, unknown>;
    const identityId = str(b.identityId, 100);
    const siteId = str(b.siteId, 100);
    if (!identityId || !siteId || !identityIds.has(identityId) || !siteIds.has(siteId)) continue;
    bindings.push({
      id: str(b.id, 100) ?? uid(),
      identityId,
      siteId,
      accountName: str(b.accountName, 100),
      relation: oneOf(b.relation, RELATIONS, 'login'),
      twoFA: b.twoFA === true ? true : undefined,
      note: str(b.note, 1000),
      createdAt: num(b.createdAt) ?? now,
      updatedAt: num(b.updatedAt) ?? now,
    });
  }

  const s = (r.settings && typeof r.settings === 'object' ? r.settings : {}) as Record<string, unknown>;
  return {
    schema: SCHEMA_VERSION,
    identities,
    sites,
    bindings,
    settings: {
      theme: oneOf(s.theme, ['system', 'light', 'dark'] as const, DEFAULT_SETTINGS.theme),
      privacy: s.privacy === true,
      remindDays: Math.min(365, Math.max(1, Math.round(num(s.remindDays) ?? DEFAULT_SETTINGS.remindDays))),
    },
  };
}

/**
 * 合并导入：按「类型 + 号码」识别同一个身份，按 id / 名称识别同一个网站，
 * 已有的数据保留本地版本，只添加新的。
 */
export function mergeDatabases(local: Database, incoming: Database): Database {
  const identityIdMap = new Map<string, string>();
  const identities = [...local.identities];
  let nextOrder = identities.reduce((m, i) => Math.max(m, i.order), -1) + 1;
  for (const inc of [...incoming.identities].sort((a, b) => a.order - b.order)) {
    const key = normalizeIdentityValue(inc.kind, inc.value);
    const match = identities.find((i) => i.kind === inc.kind && normalizeIdentityValue(i.kind, i.value) === key);
    if (match) {
      identityIdMap.set(inc.id, match.id);
    } else {
      const id = identities.some((i) => i.id === inc.id) ? uid() : inc.id;
      identityIdMap.set(inc.id, id);
      identities.push({ ...inc, id, order: nextOrder++ });
    }
  }

  const siteIdMap = new Map<string, string>();
  const sites = [...local.sites];
  for (const inc of incoming.sites) {
    const match = sites.find((s) => s.id === inc.id || s.name.toLowerCase() === inc.name.toLowerCase());
    if (match) siteIdMap.set(inc.id, match.id);
    else {
      sites.push(inc);
      siteIdMap.set(inc.id, inc.id);
    }
  }

  const key = (b: Binding) => `${b.identityId}|${b.siteId}|${(b.accountName ?? '').toLowerCase()}`;
  const bindings = [...local.bindings];
  const seen = new Set(bindings.map(key));
  for (const inc of incoming.bindings) {
    const mapped: Binding = {
      ...inc,
      identityId: identityIdMap.get(inc.identityId) ?? inc.identityId,
      siteId: siteIdMap.get(inc.siteId) ?? inc.siteId,
    };
    if (seen.has(key(mapped))) continue;
    seen.add(key(mapped));
    if (bindings.some((b) => b.id === mapped.id)) mapped.id = uid();
    bindings.push(mapped);
  }

  return { ...local, identities, sites, bindings };
}

// ———————————————————— 导出 / 导入 ————————————————————

export function toPlainBackup(db: Database, now = new Date()): PlainBackup {
  return { app: APP_ID, schema: SCHEMA_VERSION, exportedAt: now.toISOString(), data: db };
}

const PBKDF2_ITERATIONS = 310_000;

const b64 = (bytes: Uint8Array) => {
  let s = '';
  for (const byte of bytes) s += String.fromCharCode(byte);
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptBackup(db: Database, password: string, now = new Date()): Promise<EncryptedBackup> {
  if (password.length < 6) throw new BackupError('加密密码至少 6 位');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, PBKDF2_ITERATIONS);
  const plaintext = new TextEncoder().encode(JSON.stringify(db));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext));
  return {
    app: APP_ID,
    schema: SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    enc: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: b64(salt),
    iv: b64(iv),
    ciphertext: b64(ct),
  };
}

export function isEncryptedBackup(v: unknown): v is EncryptedBackup {
  return !!v && typeof v === 'object' && (v as EncryptedBackup).enc === 'AES-256-GCM';
}

export async function decryptBackup(backup: EncryptedBackup, password: string): Promise<Database> {
  const iterations = backup.iterations;
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 10_000_000) {
    throw new BackupError('加密参数异常，文件可能已损坏');
  }
  try {
    const key = await deriveKey(password, unb64(backup.salt), iterations);
    const pt = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: unb64(backup.iv) as BufferSource },
      key,
      unb64(backup.ciphertext) as BufferSource,
    );
    return sanitizeDatabase(JSON.parse(new TextDecoder().decode(pt)));
  } catch (e) {
    if (e instanceof BackupError) throw e;
    throw new BackupError('密码不对，或者文件已损坏');
  }
}

/** 解析导入的文件内容。加密文件需要传入 password。 */
export async function parseBackup(text: string, password?: string): Promise<Database> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new BackupError('不是有效的 JSON 文件');
  }
  if (isEncryptedBackup(json)) {
    if (!password) throw new BackupError('这是加密备份，需要输入密码');
    return decryptBackup(json, password);
  }
  const obj = json as Record<string, unknown>;
  if (obj && obj.app === APP_ID && obj.data) return sanitizeDatabase(obj.data);
  // 也接受直接导出的数据库对象
  if (obj && Array.isArray(obj.identities)) return sanitizeDatabase(obj);
  throw new BackupError('无法识别的备份文件');
}
