import { useState } from 'react';
import { SiteAvatar } from '../components/Avatar';
import { BindingRow } from '../components/BindingRow';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { AddBindings } from '../forms/AddBindings';
import { BindingForm } from '../forms/BindingForm';
import { bindingsOfSite, siteById, usedSites } from '../model/selectors';
import { CARD_COLORS, CATEGORY_LABEL, type Binding, type Category } from '../model/types';
import { store, useDb } from '../store/store';
import { toast } from '../store/toast';

export function SitesView() {
  const db = useDb();
  const [category, setCategory] = useState<Category | 'all'>('all');
  const [openSite, setOpenSite] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [addToSite, setAddToSite] = useState<string | null>(null);
  const [editBinding, setEditBinding] = useState<Binding | null>(null);

  const used = usedSites(db);
  const categories = (Object.keys(CATEGORY_LABEL) as Category[]).filter((c) => used.some((u) => u.site.category === c));
  const visible = used.filter((u) => category === 'all' || u.site.category === category);
  const site = openSite ? siteById(db, openSite) : undefined;
  const siteBindings = openSite ? bindingsOfSite(db, openSite) : [];

  const removeCustomSite = () => {
    if (!site || site.builtin) return;
    if (!confirm(`删除自定义网站「${site.name}」以及它的 ${siteBindings.length} 条绑定？`)) return;
    store.dispatch({ type: 'site/remove', id: site.id });
    setOpenSite(null);
    toast('已删除', store.undo);
  };

  return (
    <div className="sites">
      <div className="section-head">
        <h2>网站 / App</h2>
        <button className="btn btn-primary" onClick={() => setAdding(true)} disabled={db.identities.length === 0}>
          <Icon name="plus" size={18} /> 添加
        </button>
      </div>

      {used.length === 0 ? (
        <p className="muted center pad">
          {db.identities.length === 0 ? '先在卡包里添加邮箱或手机号。' : '还没有记录任何网站，点「添加」开始。'}
        </p>
      ) : (
        <>
          <div className="chips">
            <button className={`chip ${category === 'all' ? 'active' : ''}`} onClick={() => setCategory('all')}>
              全部 {used.length}
            </button>
            {categories.map((c) => (
              <button key={c} className={`chip ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>
                {CATEGORY_LABEL[c]}
              </button>
            ))}
          </div>
          <div className="list card-list">
            {visible.map(({ site, count }) => {
              const ids = [...new Set(bindingsOfSite(db, site.id).map((b) => b.identityId))];
              return (
                <button key={site.id} className="row" onClick={() => setOpenSite(site.id)}>
                  <SiteAvatar site={site} />
                  <span className="row-main">
                    <span className="row-title">{site.name}</span>
                    <span className="row-sub">{CATEGORY_LABEL[site.category]}</span>
                  </span>
                  <span className="row-badges">
                    <span className="dots">
                      {ids.slice(0, 4).map((id) => {
                        const i = db.identities.find((x) => x.id === id);
                        return i ? (
                          <span
                            key={id}
                            className="dot"
                            style={{ background: (CARD_COLORS[i.color] ?? CARD_COLORS.ocean)[0] }}
                            title={i.label ?? i.value}
                          >
                            <Icon name={i.kind} size={12} />
                          </span>
                        ) : null;
                      })}
                    </span>
                    <span className="count">{count}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {site && (
        <Modal
          title={site.name}
          onClose={() => setOpenSite(null)}
          footer={
            <>
              {!site.builtin && (
                <button className="btn btn-danger-ghost" onClick={removeCustomSite}>
                  <Icon name="trash" size={18} /> 删除网站
                </button>
              )}
              <span className="spacer" />
              <button className="btn btn-primary" onClick={() => setAddToSite(site.id)}>
                <Icon name="plus" size={18} /> 再绑一个号码
              </button>
            </>
          }
        >
          <div className="binding-head">
            <SiteAvatar site={site} size={44} />
            <div>
              <strong>{site.name}</strong>
              <div className="muted">
                {[site.domain, CATEGORY_LABEL[site.category], site.builtin ? '内置' : '自定义'].filter(Boolean).join(' · ')}
              </div>
            </div>
          </div>
          <div className="list">
            {siteBindings.map((b) => (
              <BindingRow key={b.id} db={db} binding={b} show="identity" onClick={() => setEditBinding(b)} />
            ))}
          </div>
        </Modal>
      )}

      {adding && <AddBindings onClose={() => setAdding(false)} />}
      {addToSite && <AddBindings siteId={addToSite} onClose={() => setAddToSite(null)} />}
      {editBinding && <BindingForm binding={editBinding} onClose={() => setEditBinding(null)} />}
    </div>
  );
}
