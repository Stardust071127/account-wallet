import { describe, expect, it } from 'vitest';
import {
  daysUntil,
  formatPhone,
  guessCarrier,
  maskEmail,
  maskPhone,
  emailProvider,
} from '../src/model/format';
import { DuplicateIdentityError, reduce, type IdentityInput } from '../src/model/reducer';
import { orphanedBindings, renewalReminders, search, stats, usedSites } from '../src/model/selectors';
import { emptyDatabase, type Database } from '../src/model/types';

const phone = (value: string, extra: Partial<IdentityInput> = {}): IdentityInput => ({
  kind: 'phone',
  value,
  color: 'ocean',
  status: 'active',
  ...extra,
});
const email = (value: string): IdentityInput => ({ kind: 'email', value, color: 'violet', status: 'active' });

function seed(): Database {
  let db = emptyDatabase();
  db = reduce(db, { type: 'identity/add', id: 'p1', input: phone('13812345678') });
  db = reduce(db, { type: 'identity/add', id: 'e1', input: email('me@qq.com') });
  db = reduce(db, {
    type: 'binding/add',
    inputs: [
      { identityId: 'p1', siteId: 'p:wechat', relation: 'login' },
      { identityId: 'p1', siteId: 'p:alipay', relation: 'login', twoFA: true },
      { identityId: 'e1', siteId: 'p:github', relation: 'login', accountName: 'octo' },
    ],
  });
  return db;
}

describe('format', () => {
  it('formats and masks phone numbers', () => {
    expect(formatPhone('13812345678')).toBe('138 1234 5678');
    expect(formatPhone('+86 138-1234-5678')).toBe('+86 138 1234 5678');
    expect(maskPhone('13812345678')).toBe('138 •••• 5678');
    expect(maskPhone('+8613812345678')).toBe('+86 138 •••• 5678');
  });

  it('masks emails and detects providers', () => {
    expect(maskEmail('alice@gmail.com')).toBe('al•••@gmail.com');
    expect(emailProvider('x@foxmail.com')).toBe('QQ 邮箱');
    expect(emailProvider('x@163.com')).toBe('网易邮箱');
    expect(emailProvider('x@example.org')).toBe('example.org');
  });

  it('guesses carriers from prefix', () => {
    expect(guessCarrier('13812345678')).toBe('中国移动');
    expect(guessCarrier('18612345678')).toBe('中国联通');
    expect(guessCarrier('18912345678')).toBe('中国电信');
    expect(guessCarrier('19212345678')).toBe('中国广电');
    expect(guessCarrier('+14155550100')).toBe('海外号码');
  });

  it('counts days until a date', () => {
    const now = new Date(2026, 11, 25);
    expect(daysUntil('2026-12-25', now)).toBe(0);
    expect(daysUntil('2027-01-01', now)).toBe(7);
    expect(daysUntil('2026-12-20', now)).toBe(-5);
    expect(daysUntil('bad', now)).toBeUndefined();
  });
});

describe('reducer', () => {
  it('rejects duplicate identities regardless of formatting', () => {
    const db = seed();
    expect(() => reduce(db, { type: 'identity/add', input: phone('138 1234 5678') })).toThrow(DuplicateIdentityError);
    expect(() => reduce(db, { type: 'identity/add', input: email('ME@QQ.COM') })).toThrow(DuplicateIdentityError);
  });

  it('does not add the same binding twice', () => {
    const db = seed();
    const next = reduce(db, {
      type: 'binding/add',
      inputs: [{ identityId: 'p1', siteId: 'p:wechat', relation: 'bound' }],
    });
    expect(next).toBe(db);
    const withAlt = reduce(db, {
      type: 'binding/add',
      inputs: [{ identityId: 'p1', siteId: 'p:wechat', relation: 'login', accountName: '小号' }],
    });
    expect(withAlt.bindings).toHaveLength(4);
  });

  it('removes bindings together with their identity', () => {
    const db = reduce(seed(), { type: 'identity/remove', id: 'p1' });
    expect(db.identities.map((i) => i.id)).toEqual(['e1']);
    expect(db.bindings).toHaveLength(1);
  });

  it('reorders identities', () => {
    let db = seed();
    db = reduce(db, { type: 'identity/add', id: 'p2', input: phone('18612345678') });
    db = reduce(db, { type: 'identity/move', id: 'p2', to: 0 });
    const order = [...db.identities].sort((a, b) => a.order - b.order).map((i) => i.id);
    expect(order).toEqual(['p2', 'p1', 'e1']);
  });

  it('reassigns bindings to a new number and merges duplicates', () => {
    let db = seed();
    db = reduce(db, { type: 'identity/add', id: 'p2', input: phone('18612345678') });
    db = reduce(db, { type: 'binding/add', inputs: [{ identityId: 'p2', siteId: 'p:wechat', relation: 'login' }] });
    const ids = db.bindings.filter((b) => b.identityId === 'p1').map((b) => b.id);
    db = reduce(db, { type: 'binding/reassign', ids, identityId: 'p2' });
    expect(db.bindings.filter((b) => b.identityId === 'p1')).toHaveLength(0);
    expect(db.bindings.filter((b) => b.identityId === 'p2').map((b) => b.siteId).sort()).toEqual([
      'p:alipay',
      'p:wechat',
    ]);
  });

  it('merges duplicates when a binding is moved to another number', () => {
    let db = seed();
    db = reduce(db, { type: 'binding/add', inputs: [{ identityId: 'e1', siteId: 'p:wechat', relation: 'bound' }] });
    const id = db.bindings.find((b) => b.identityId === 'e1' && b.siteId === 'p:wechat')!.id;
    db = reduce(db, { type: 'binding/update', id, patch: { identityId: 'p1' } });
    expect(db.bindings.filter((b) => b.identityId === 'p1' && b.siteId === 'p:wechat')).toHaveLength(1);
  });

  it('does not mutate the previous state', () => {
    const db = seed();
    const snapshot = JSON.stringify(db);
    reduce(db, { type: 'identity/remove', id: 'p1' });
    reduce(db, { type: 'settings/update', patch: { privacy: true } });
    expect(JSON.stringify(db)).toBe(snapshot);
  });
});

describe('selectors', () => {
  it('computes stats and used sites', () => {
    const db = seed();
    expect(stats(db)).toMatchObject({ emails: 1, phones: 1, sites: 3, bindings: 3, without2FA: 2 });
    expect(usedSites(db).map((x) => x.site.name)).toContain('GitHub');
  });

  it('finds renewal reminders within the window', () => {
    let db = seed();
    db = reduce(db, { type: 'identity/update', id: 'p1', patch: { renewDate: '2027-01-10' } });
    const now = new Date(2026, 11, 25);
    expect(renewalReminders(db, now)).toEqual([expect.objectContaining({ days: 16 })]);
    db = reduce(db, { type: 'settings/update', patch: { remindDays: 7 } });
    expect(renewalReminders(db, now)).toEqual([]);
  });

  it('flags bindings left on cancelled numbers', () => {
    let db = seed();
    expect(orphanedBindings(db)).toEqual([]);
    db = reduce(db, { type: 'identity/update', id: 'p1', patch: { status: 'cancelled' } });
    expect(orphanedBindings(db)[0].bindings).toHaveLength(2);
  });

  it('searches by site, account name and partial digits', () => {
    const db = seed();
    expect(search(db, '支付宝').bindings).toHaveLength(1);
    expect(search(db, 'octo').bindings).toHaveLength(1);
    expect(search(db, '5678').identities.map((i) => i.id)).toEqual(['p1']);
  });
});
