import { useEffect, useState } from 'react';
import { SiteAvatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { displayIdentity } from '../model/format';
import { bindingsOf, siteById, sortedIdentities } from '../model/selectors';
import { RELATION_LABEL, type Category } from '../model/types';
import { store, useDb } from '../store/store';
import { toast } from '../store/toast';

// 换号时建议优先处理的类别：钱和身份相关的最先换
const PRIORITY: Category[] = ['finance', 'gov', 'cloud', 'social', 'work', 'shopping', 'travel', 'ai', 'media', 'game', 'other'];

/** 换号助手：把旧号码上的绑定逐条迁到新号码，最后安心注销旧号 */
export function MigrateView() {
  const db = useDb();
  const identities = sortedIdentities(db);
  const privacy = db.settings.privacy;

  const defaultFrom =
    identities.find((i) => i.status !== 'active' && bindingsOf(db, i.id).length > 0) ??
    identities.find((i) => bindingsOf(db, i.id).length > 0);
  const [fromId, setFromId] = useState(defaultFrom?.id ?? '');
  const from = identities.find((i) => i.id === fromId);
  const candidates = identities.filter((i) => i.id !== fromId && i.status === 'active');
  const [toId, setToId] = useState('');
  const [checked, setChecked] = useState<Set<string>>(new Set());
  // 记下迁走时的网站，绑定合并去重后 id 可能消失，但列表仍要显示
  const [done, setDone] = useState<{ id: string; siteId: string }[]>([]);

  // 切换旧号码时重置，并默认选一个同类型的新号码
  useEffect(() => {
    setChecked(new Set());
    setDone([]);
    const sameKind = candidates.find((i) => i.kind === from?.kind) ?? candidates[0];
    setToId(sameKind?.id ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromId]);

  if (identities.length < 2) {
    return (
      <div className="migrate">
        <h2>换号助手</h2>
        <p className="muted pad">要换掉一个手机号或邮箱时，这里会列出它绑定的所有网站，逐个换绑到新号码。先在卡包里添加至少两个号码。</p>
      </div>
    );
  }

  const pending = from
    ? [...bindingsOf(db, from.id)].sort((a, b) => {
        const sa = siteById(db, a.siteId);
        const sb = siteById(db, b.siteId);
        return (
          PRIORITY.indexOf(sa?.category ?? 'other') - PRIORITY.indexOf(sb?.category ?? 'other') ||
          (sa?.name ?? '').localeCompare(sb?.name ?? '', 'zh-CN')
        );
      })
    : [];
  const total = pending.length + done.length;
  const to = identities.find((i) => i.id === toId);

  const toggle = (id: string) =>
    setChecked((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const migrate = (ids: string[]) => {
    if (!to || ids.length === 0) return;
    store.dispatch({ type: 'binding/reassign', ids, identityId: to.id });
    const moved = ids.map((id) => ({ id, siteId: store.db.bindings.find((b) => b.id === id)?.siteId ?? '' }));
    setDone((d) => [...d, ...moved]);
    setChecked(new Set());
    toast(`已把 ${ids.length} 条绑定迁到 ${displayIdentity(to, privacy)}`, () => {
      store.undo();
      setDone((d) => d.filter((x) => !ids.includes(x.id)));
    });
  };

  return (
    <div className="migrate">
      <div className="section-head">
        <h2>换号助手</h2>
      </div>

      <div className="migrate-pick">
        <label className="field">
          <span>要换掉的号码</span>
          <select value={fromId} onChange={(e) => setFromId(e.target.value)}>
            <option value="" disabled>
              选择号码
            </option>
            {identities.map((i) => (
              <option key={i.id} value={i.id}>
                {displayIdentity(i, privacy)}
                {i.label ? `（${i.label}）` : ''} · {bindingsOf(db, i.id).length} 个绑定
              </option>
            ))}
          </select>
        </label>
        <Icon name="right" className="migrate-arrow" />
        <label className="field">
          <span>换绑到</span>
          <select value={toId} onChange={(e) => setToId(e.target.value)}>
            <option value="" disabled>
              选择新号码
            </option>
            {candidates.map((i) => (
              <option key={i.id} value={i.id}>
                {displayIdentity(i, privacy)}
                {i.label ? `（${i.label}）` : ''}
              </option>
            ))}
          </select>
        </label>
      </div>

      {from && total > 0 && (
        <div className="punch" aria-label={`已换绑 ${done.length} / ${total}`}>
          <div className="punch-holes">
            {Array.from({ length: total }, (_, k) => (
              <span key={k} className={k < done.length ? 'punched' : ''} />
            ))}
          </div>
          <span className="punch-count mono">
            {done.length}/{total}
          </span>
        </div>
      )}

      {from && pending.length > 0 && (
        <section className="panel">
          <header className="panel-head">
            <p className="muted">在对应网站里改好绑定后，勾选并标记为已换绑。已按「支付金融 → 政务 → 账号云服务 → 社交」排序。</p>
          </header>
          <div className="list">
            {pending.map((b) => {
              const site = siteById(db, b.siteId);
              if (!site) return null;
              return (
                <label key={b.id} className={`row row-check ${checked.has(b.id) ? 'active' : ''}`}>
                  <input type="checkbox" checked={checked.has(b.id)} onChange={() => toggle(b.id)} />
                  <SiteAvatar site={site} />
                  <span className="row-main">
                    <span className="row-title">{site.name}</span>
                    <span className="row-sub">
                      {[RELATION_LABEL[b.relation], b.accountName, b.note].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
          <div className="btn-row">
            <button
              className="btn"
              onClick={() =>
                setChecked(checked.size === pending.length ? new Set() : new Set(pending.map((b) => b.id)))
              }
            >
              {checked.size === pending.length ? '取消全选' : '全选'}
            </button>
            <button className="btn btn-primary" disabled={!to || checked.size === 0} onClick={() => migrate([...checked])}>
              <Icon name="check" size={18} /> {checked.size ? `标记 ${checked.size} 条为已换绑` : '标记为已换绑'}
            </button>
          </div>
        </section>
      )}

      {done.length > 0 && (
        <section className="done-list">
          <h3>本次已迁走</h3>
          {done.map(({ id, siteId }) => {
            const site = siteById(db, siteId);
            return site ? (
              <div key={id} className="done-item">
                <span className="done-name">{site.name}</span>
                <span className="mini-stamp">已迁</span>
              </div>
            ) : null;
          })}
        </section>
      )}

      {from && pending.length === 0 && (
        <section className="panel center pad">
          <p>
            <strong>{displayIdentity(from, privacy)}</strong> 上已经没有绑定了。
          </p>
          {from.status !== 'cancelled' && (
            <button
              className="btn"
              onClick={() => {
                store.dispatch({ type: 'identity/update', id: from.id, patch: { status: 'cancelled' } });
                toast('已标记为已注销', store.undo);
              }}
            >
              把它标记为已注销
            </button>
          )}
        </section>
      )}

      <section className="tips">
        <h3>换号小贴士</h3>
        <ul>
          <li>先换银行、支付、政务类，这些通常需要本人到场或人脸验证，耗时最久。</li>
          <li>旧号码在全部换完之前不要停机，很多网站换绑时需要旧号接收验证码。</li>
          <li>手机号注销后，运营商会在一段时间后重新放号，新机主可能用验证码登录你没换绑的账号。</li>
          <li>可以用中国信通院的「一号通查」查手机号关联了哪些互联网账号，用「一证通查」查身份证名下还有哪些手机号。</li>
        </ul>
      </section>
    </div>
  );
}
