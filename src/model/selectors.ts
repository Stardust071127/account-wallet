import { daysUntil, normalizePhone } from './format';
import { PRESET_MAP, PRESET_SITES } from './presets';
import type { Binding, Database, Identity, Site } from './types';

export function sortedIdentities(db: Database): Identity[] {
  return [...db.identities].sort((a, b) => a.order - b.order);
}

/** 内置 + 自定义网站 */
export function allSites(db: Database): Site[] {
  return [...PRESET_SITES, ...db.sites];
}

export function siteById(db: Database, id: string): Site | undefined {
  return PRESET_MAP.get(id) ?? db.sites.find((s) => s.id === id);
}

export function bindingsOf(db: Database, identityId: string): Binding[] {
  return db.bindings.filter((b) => b.identityId === identityId);
}

export function bindingsOfSite(db: Database, siteId: string): Binding[] {
  return db.bindings.filter((b) => b.siteId === siteId);
}

/** 至少有一条绑定的网站，按绑定数从多到少 */
export function usedSites(db: Database): { site: Site; count: number }[] {
  const counts = new Map<string, number>();
  for (const b of db.bindings) counts.set(b.siteId, (counts.get(b.siteId) ?? 0) + 1);
  const out: { site: Site; count: number }[] = [];
  for (const [id, count] of counts) {
    const site = siteById(db, id);
    if (site) out.push({ site, count });
  }
  return out.sort((a, b) => b.count - a.count || a.site.name.localeCompare(b.site.name, 'zh-CN'));
}

export interface Reminder {
  identity: Identity;
  days: number;
}

/** 在 remindDays 天内需要保号 / 续费的号码（含已过期） */
export function renewalReminders(db: Database, now: Date = new Date()): Reminder[] {
  const out: Reminder[] = [];
  for (const identity of db.identities) {
    if (identity.kind !== 'phone' || identity.status === 'cancelled' || !identity.renewDate) continue;
    const days = daysUntil(identity.renewDate, now);
    if (days !== undefined && days <= db.settings.remindDays) out.push({ identity, days });
  }
  return out.sort((a, b) => a.days - b.days);
}

export interface Stats {
  emails: number;
  phones: number;
  sites: number;
  bindings: number;
  without2FA: number;
  monthlyFee: number;
}

export function stats(db: Database): Stats {
  const active = db.identities.filter((i) => i.status !== 'cancelled');
  return {
    emails: active.filter((i) => i.kind === 'email').length,
    phones: active.filter((i) => i.kind === 'phone').length,
    sites: new Set(db.bindings.map((b) => b.siteId)).size,
    bindings: db.bindings.length,
    without2FA: db.bindings.filter((b) => b.relation === 'login' && !b.twoFA).length,
    monthlyFee: active.reduce((sum, i) => sum + (i.kind === 'phone' && i.monthlyFee ? i.monthlyFee : 0), 0),
  };
}

/**
 * 风险提示：已停用 / 已注销的号码上仍然挂着的绑定。
 * 号码注销后会被运营商二次放号，新机主可能用验证码登录你的账号。
 */
export function orphanedBindings(db: Database): { identity: Identity; bindings: Binding[] }[] {
  return db.identities
    .filter((i) => i.status !== 'active')
    .map((identity) => ({ identity, bindings: bindingsOf(db, identity.id) }))
    .filter((x) => x.bindings.length > 0);
}

/** 搜索身份、网站名、域名、账号名、备注 */
export function search(db: Database, query: string): { identities: Identity[]; bindings: Binding[] } {
  const q = query.trim().toLowerCase();
  if (!q) return { identities: [], bindings: [] };
  const qDigits = normalizePhone(q).replace('+', '');
  const hit = (s?: string) => !!s && s.toLowerCase().includes(q);
  const identities = db.identities.filter(
    (i) =>
      hit(i.value) ||
      hit(i.label) ||
      hit(i.note) ||
      hit(i.carrier) ||
      (i.kind === 'phone' && qDigits.length >= 3 && normalizePhone(i.value).includes(qDigits)),
  );
  const bindings = db.bindings.filter((b) => {
    const site = siteById(db, b.siteId);
    return hit(site?.name) || hit(site?.domain) || hit(b.accountName) || hit(b.note);
  });
  return { identities, bindings };
}
