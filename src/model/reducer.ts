import { normalizeIdentityValue, uid } from './format';
import type { Binding, Database, Identity, Settings, Site } from './types';

export type IdentityInput = Omit<Identity, 'id' | 'order' | 'createdAt' | 'updatedAt'>;
export type BindingInput = Omit<Binding, 'id' | 'createdAt' | 'updatedAt'>;
export type SiteInput = Omit<Site, 'id' | 'builtin'>;

export type Action =
  | { type: 'identity/add'; input: IdentityInput; id?: string }
  | { type: 'identity/update'; id: string; patch: Partial<IdentityInput> }
  | { type: 'identity/remove'; id: string }
  | { type: 'identity/move'; id: string; to: number }
  | { type: 'site/add'; input: SiteInput; id?: string }
  | { type: 'site/update'; id: string; patch: Partial<SiteInput> }
  | { type: 'site/remove'; id: string }
  | { type: 'binding/add'; inputs: BindingInput[] }
  | { type: 'binding/update'; id: string; patch: Partial<BindingInput> }
  | { type: 'binding/remove'; id: string }
  /** 换号：把一条绑定改挂到另一个身份上 */
  | { type: 'binding/reassign'; ids: string[]; identityId: string }
  | { type: 'settings/update'; patch: Partial<Settings> }
  | { type: 'db/replace'; db: Database };

export class DuplicateIdentityError extends Error {
  constructor(public existing: Identity) {
    super('这个号码已经添加过了');
  }
}

export function findDuplicateIdentity(
  db: Database,
  kind: Identity['kind'],
  value: string,
  exceptId?: string,
): Identity | undefined {
  const key = normalizeIdentityValue(kind, value);
  return db.identities.find(
    (i) => i.id !== exceptId && i.kind === kind && normalizeIdentityValue(i.kind, i.value) === key,
  );
}

function bindingKey(b: Pick<Binding, 'identityId' | 'siteId' | 'accountName'>): string {
  return `${b.identityId}|${b.siteId}|${(b.accountName ?? '').trim().toLowerCase()}`;
}

/** 去掉「同一号码 + 同一网站 + 同一账号名」的重复绑定，保留先出现的那条 */
function dedupeBindings(bindings: Binding[]): Binding[] {
  const seen = new Set<string>();
  return bindings.filter((b) => {
    const key = bindingKey(b);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** 纯函数：根据 action 返回新的数据库，不修改原对象 */
export function reduce(db: Database, action: Action, now: number = Date.now()): Database {
  switch (action.type) {
    case 'identity/add': {
      const dup = findDuplicateIdentity(db, action.input.kind, action.input.value);
      if (dup) throw new DuplicateIdentityError(dup);
      const order = db.identities.reduce((m, i) => Math.max(m, i.order), -1) + 1;
      const identity: Identity = {
        ...action.input,
        value: action.input.value.trim(),
        id: action.id ?? uid(),
        order,
        createdAt: now,
        updatedAt: now,
      };
      return { ...db, identities: [...db.identities, identity] };
    }
    case 'identity/update': {
      const current = db.identities.find((i) => i.id === action.id);
      if (!current) return db;
      if (action.patch.value !== undefined || action.patch.kind !== undefined) {
        const kind = action.patch.kind ?? current.kind;
        const value = action.patch.value ?? current.value;
        const dup = findDuplicateIdentity(db, kind, value, action.id);
        if (dup) throw new DuplicateIdentityError(dup);
      }
      return {
        ...db,
        identities: db.identities.map((i) =>
          i.id === action.id
            ? { ...i, ...action.patch, value: (action.patch.value ?? i.value).trim(), updatedAt: now }
            : i,
        ),
      };
    }
    case 'identity/remove':
      return {
        ...db,
        identities: db.identities.filter((i) => i.id !== action.id),
        bindings: db.bindings.filter((b) => b.identityId !== action.id),
      };
    case 'identity/move': {
      const sorted = [...db.identities].sort((a, b) => a.order - b.order);
      const from = sorted.findIndex((i) => i.id === action.id);
      if (from < 0) return db;
      const [item] = sorted.splice(from, 1);
      const to = Math.max(0, Math.min(sorted.length, action.to));
      sorted.splice(to, 0, item);
      const orderOf = new Map(sorted.map((i, idx) => [i.id, idx]));
      return { ...db, identities: db.identities.map((i) => ({ ...i, order: orderOf.get(i.id)! })) };
    }
    case 'site/add': {
      const site: Site = { ...action.input, name: action.input.name.trim(), id: action.id ?? uid() };
      return { ...db, sites: [...db.sites, site] };
    }
    case 'site/update':
      return {
        ...db,
        sites: db.sites.map((s) => (s.id === action.id ? { ...s, ...action.patch } : s)),
      };
    case 'site/remove':
      return {
        ...db,
        sites: db.sites.filter((s) => s.id !== action.id),
        bindings: db.bindings.filter((b) => b.siteId !== action.id),
      };
    case 'binding/add': {
      const existing = new Set(db.bindings.map(bindingKey));
      const added: Binding[] = [];
      for (const input of action.inputs) {
        const clean = { ...input, accountName: input.accountName?.trim() || undefined };
        const key = bindingKey(clean);
        if (existing.has(key)) continue; // 同一个号在同一网站同一账号名，不重复添加
        existing.add(key);
        added.push({ ...clean, id: uid(), createdAt: now, updatedAt: now });
      }
      if (added.length === 0) return db;
      return { ...db, bindings: [...db.bindings, ...added] };
    }
    case 'binding/update':
      return {
        ...db,
        // 改了号码或账号名后可能和已有绑定重复，合并掉
        bindings: dedupeBindings(db.bindings.map((b) =>
          b.id === action.id
            ? {
                ...b,
                ...action.patch,
                accountName:
                  'accountName' in action.patch ? action.patch.accountName?.trim() || undefined : b.accountName,
                updatedAt: now,
              }
            : b,
        )),
      };
    case 'binding/remove':
      return { ...db, bindings: db.bindings.filter((b) => b.id !== action.id) };
    case 'binding/reassign': {
      const ids = new Set(action.ids);
      const moved = db.bindings.map((b) =>
        ids.has(b.id) ? { ...b, identityId: action.identityId, updatedAt: now } : b,
      );
      // 如果新号码上已经有完全相同的绑定，合并掉重复项
      return { ...db, bindings: dedupeBindings(moved) };
    }
    case 'settings/update':
      return { ...db, settings: { ...db.settings, ...action.patch } };
    case 'db/replace':
      return action.db;
  }
}

/** 这些操作只改偏好设置，不进入撤销历史 */
export function isUndoable(action: Action): boolean {
  return action.type !== 'settings/update';
}
