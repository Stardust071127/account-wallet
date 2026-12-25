import { useMemo, useState } from 'react';
import { SiteAvatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { displayIdentity, uid } from '../model/format';
import { allSites, bindingsOf, siteById, sortedIdentities } from '../model/selectors';
import { CATEGORY_LABEL, RELATION_LABEL, type Category, type Relation } from '../model/types';
import { store, useDb } from '../store/store';
import { toast } from '../store/toast';

interface Props {
  identityId?: string;
  siteId?: string;
  onClose: () => void;
}

/** 点选添加：先多选网站，再选用哪个号码 */
export function AddBindings({ identityId: fixedIdentity, siteId: fixedSite, onClose }: Props) {
  const db = useDb();
  const [step, setStep] = useState<1 | 2>(fixedSite ? 2 : 1);
  const [selected, setSelected] = useState<string[]>(fixedSite ? [fixedSite] : []);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | 'all'>('all');
  const [identityId, setIdentityId] = useState(fixedIdentity ?? sortedIdentities(db)[0]?.id ?? '');
  const [relation, setRelation] = useState<Relation>('login');
  const [accountName, setAccountName] = useState('');
  const [twoFA, setTwoFA] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customDomain, setCustomDomain] = useState('');

  const sites = allSites(db);
  const already = useMemo(
    () => new Set(fixedIdentity ? bindingsOf(db, fixedIdentity).map((b) => b.siteId) : []),
    [db, fixedIdentity],
  );
  const q = query.trim().toLowerCase();
  const visible = sites.filter(
    (s) =>
      (category === 'all' || s.category === category) &&
      (!q || s.name.toLowerCase().includes(q) || s.domain?.toLowerCase().includes(q)),
  );
  const categories = (Object.keys(CATEGORY_LABEL) as Category[]).filter((c) => sites.some((s) => s.category === c));

  const toggle = (id: string) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const addCustom = () => {
    const name = customName.trim();
    if (!name) return;
    const existing = sites.find((s) => s.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      if (!selected.includes(existing.id)) toggle(existing.id);
    } else {
      const id = uid();
      store.dispatch({
        type: 'site/add',
        id,
        input: { name, domain: customDomain.trim() || undefined, category: category === 'all' ? 'other' : category },
      });
      setSelected((cur) => [...cur, id]);
    }
    setCustomName('');
    setCustomDomain('');
    setCustomOpen(false);
  };

  const identities = sortedIdentities(db).filter((i) => i.status !== 'cancelled' || i.id === fixedIdentity);

  const save = () => {
    if (!identityId || selected.length === 0) return;
    const before = store.db.bindings.length;
    store.dispatch({
      type: 'binding/add',
      inputs: selected.map((siteId) => ({
        identityId,
        siteId,
        relation,
        accountName: accountName || undefined,
        twoFA: twoFA || undefined,
      })),
    });
    const added = store.db.bindings.length - before;
    toast(added > 0 ? `已添加 ${added} 条绑定` : '这些绑定已经存在了');
    onClose();
  };

  if (step === 1) {
    return (
      <Modal
        title="选择网站 / App"
        wide
        onClose={onClose}
        footer={
          <>
            <span className="muted">已选 {selected.length} 个</span>
            <span className="spacer" />
            <button className="btn" onClick={onClose}>
              取消
            </button>
            <button className="btn btn-primary" disabled={selected.length === 0} onClick={() => setStep(2)}>
              下一步
            </button>
          </>
        }
      >
        <div className="search-box">
          <Icon name="search" size={18} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索网站或域名" />
        </div>
        <div className="chips">
          <button className={`chip ${category === 'all' ? 'active' : ''}`} onClick={() => setCategory('all')}>
            全部
          </button>
          {categories.map((c) => (
            <button key={c} className={`chip ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>
              {CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>
        <div className="site-grid">
          {visible.map((s) => {
            const on = selected.includes(s.id);
            return (
              <button
                key={s.id}
                className={`site-tile ${on ? 'active' : ''}`}
                onClick={() => toggle(s.id)}
                aria-pressed={on}
              >
                <SiteAvatar site={s} size={40} />
                <span className="site-tile-name">{s.name}</span>
                {already.has(s.id) && <span className="site-tile-hint">已绑定</span>}
                {on && (
                  <span className="site-tile-check">
                    <Icon name="check" size={14} />
                  </span>
                )}
              </button>
            );
          })}
          <button className="site-tile site-tile-add" onClick={() => setCustomOpen(true)}>
            <span className="avatar avatar-add">
              <Icon name="plus" />
            </span>
            <span className="site-tile-name">自定义</span>
          </button>
        </div>
        {visible.length === 0 && q && <p className="muted center">没有找到「{query}」，可以添加为自定义网站。</p>}
        {customOpen && (
          <div className="inline-form">
            <input
              autoFocus
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="网站 / App 名称"
              maxLength={40}
              onKeyDown={(e) => e.key === 'Enter' && addCustom()}
            />
            <input
              value={customDomain}
              onChange={(e) => setCustomDomain(e.target.value)}
              placeholder="域名（可选）"
              maxLength={100}
              onKeyDown={(e) => e.key === 'Enter' && addCustom()}
            />
            <button className="btn btn-primary" onClick={addCustom} disabled={!customName.trim()}>
              添加
            </button>
          </div>
        )}
      </Modal>
    );
  }

  return (
    <Modal
      title={fixedIdentity ? '绑定信息' : '绑定到哪个号码'}
      onClose={onClose}
      footer={
        <>
          {!fixedSite && (
            <button className="btn" onClick={() => setStep(1)}>
              <Icon name="left" size={18} /> 上一步
            </button>
          )}
          <span className="spacer" />
          <button className="btn btn-primary" disabled={!identityId} onClick={save}>
            添加 {selected.length} 条绑定
          </button>
        </>
      }
    >
      <div className="selected-sites">
        {selected.map((id) => {
          const s = siteById(db, id);
          return s ? (
            <span key={id} className="selected-site">
              <SiteAvatar site={s} size={20} /> {s.name}
            </span>
          ) : null;
        })}
      </div>

      {!fixedIdentity && (
        <div className="field">
          <span>号码</span>
          {identities.length === 0 ? (
            <p className="muted">还没有邮箱或手机号，请先在卡包里添加。</p>
          ) : (
            <div className="identity-pick">
              {identities.map((i) => (
                <label key={i.id} className={`identity-option ${identityId === i.id ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="identity"
                    checked={identityId === i.id}
                    onChange={() => setIdentityId(i.id)}
                  />
                  <Icon name={i.kind} size={16} />
                  <span>{displayIdentity(i, db.settings.privacy)}</span>
                  {i.label && <em>{i.label}</em>}
                </label>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="field">
        <span>关系</span>
        <div className="segmented">
          {(Object.keys(RELATION_LABEL) as Relation[]).map((r) => (
            <button key={r} type="button" className={relation === r ? 'active' : ''} onClick={() => setRelation(r)}>
              {RELATION_LABEL[r]}
            </button>
          ))}
        </div>
      </div>

      <label className="field">
        <span>账号名 / 昵称（可选）</span>
        <input
          value={accountName}
          onChange={(e) => setAccountName(e.target.value)}
          placeholder="同一网站有多个账号时用来区分"
          maxLength={60}
        />
      </label>

      <label className="check">
        <input type="checkbox" checked={twoFA} onChange={(e) => setTwoFA(e.target.checked)} />
        已开启两步验证
      </label>
    </Modal>
  );
}
