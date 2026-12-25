import { useEffect, useRef, useState } from 'react';
import { BindingRow } from '../components/BindingRow';
import { Icon } from '../components/Icon';
import { IdentityCard } from '../components/IdentityCard';
import { AddBindings } from '../forms/AddBindings';
import { BindingForm } from '../forms/BindingForm';
import { IdentityForm } from '../forms/IdentityForm';
import { displayIdentity, emailProvider } from '../model/format';
import { bindingsOf, orphanedBindings, renewalReminders, siteById, sortedIdentities, stats } from '../model/selectors';
import { STATUS_LABEL, type Binding, type IdentityKind } from '../model/types';
import { store, useDb } from '../store/store';
import { toast } from '../store/toast';
import { sampleDatabase } from '../sample';

type Filter = 'all' | IdentityKind;

export function WalletView({ focusId, onFocused }: { focusId?: string; onFocused?: () => void }) {
  const db = useDb();
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const [adding, setAdding] = useState<IdentityKind | null>(null);
  const [editing, setEditing] = useState(false);
  const [addingBindings, setAddingBindings] = useState(false);
  const [editBinding, setEditBinding] = useState<Binding | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const identities = sortedIdentities(db).filter((i) => filter === 'all' || i.kind === filter);
  const selected = db.identities.find((i) => i.id === selectedId) ?? identities[0];
  const privacy = db.settings.privacy;

  // 从搜索结果跳转过来时，选中并滚动到对应卡片
  useEffect(() => {
    if (!focusId) return;
    setFilter('all');
    setSelectedId(focusId);
    onFocused?.();
  }, [focusId, onFocused]);

  useEffect(() => {
    if (!selected) return;
    const el = scroller.current?.querySelector<HTMLElement>(`[data-id="${selected.id}"]`);
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [selected?.id, filter]);

  if (db.identities.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-illustration">
          <Icon name="wallet" size={48} />
        </div>
        <h2>记下每个号码绑了什么</h2>
        <p>添加你的邮箱和手机号，再点选它们注册或绑定过的网站和 App。数据只保存在这台设备上。</p>
        <div className="empty-actions">
          <button className="btn btn-primary" onClick={() => setAdding('phone')}>
            <Icon name="phone" size={18} /> 添加手机号
          </button>
          <button className="btn" onClick={() => setAdding('email')}>
            <Icon name="mail" size={18} /> 添加邮箱
          </button>
        </div>
        <button
          className="link-btn"
          onClick={() => {
            store.dispatch({ type: 'db/replace', db: { ...sampleDatabase(), settings: db.settings } });
            toast('已载入示例数据，可在设置里清空', store.undo);
          }}
        >
          先看看示例数据
        </button>
        {adding && <IdentityForm defaultKind={adding} onClose={() => setAdding(null)} onSaved={setSelectedId} />}
      </div>
    );
  }

  const s = stats(db);
  const reminders = renewalReminders(db);
  const orphans = orphanedBindings(db);
  const bindings = selected ? bindingsOf(db, selected.id) : [];
  const sortedIds = sortedIdentities(db).map((i) => i.id);
  const position = selected ? sortedIds.indexOf(selected.id) : -1;

  // 按关系分组：注册登录 > 安全绑定 > 找回用
  const order = { login: 0, bound: 1, recovery: 2 } as const;
  const sortedBindings = [...bindings].sort(
    (a, b) =>
      order[a.relation] - order[b.relation] ||
      (siteById(db, a.siteId)?.name ?? '').localeCompare(siteById(db, b.siteId)?.name ?? '', 'zh-CN'),
  );

  return (
    <div className="wallet">
      <section className="stats">
        <div>
          <strong>{s.phones}</strong>
          <span>手机号</span>
        </div>
        <div>
          <strong>{s.emails}</strong>
          <span>邮箱</span>
        </div>
        <div>
          <strong>{s.sites}</strong>
          <span>网站 / App</span>
        </div>
        <div>
          <strong>¥{s.monthlyFee % 1 ? s.monthlyFee.toFixed(1) : s.monthlyFee}</strong>
          <span>月租合计</span>
        </div>
      </section>

      {reminders.length > 0 && (
        <section className="notice notice-warn">
          <Icon name="alert" size={18} />
          <div>
            {reminders.map(({ identity, days }) => (
              <button key={identity.id} className="notice-line" onClick={() => setSelectedId(identity.id)}>
                {displayIdentity(identity, privacy)}{' '}
                {days < 0 ? `保号已过期 ${-days} 天` : days === 0 ? '今天需要保号' : `${days} 天后需要保号 / 续费`}
              </button>
            ))}
          </div>
        </section>
      )}

      {orphans.length > 0 && (
        <section className="notice notice-danger">
          <Icon name="shield" size={18} />
          <div>
            {orphans.map(({ identity, bindings }) => (
              <button key={identity.id} className="notice-line" onClick={() => setSelectedId(identity.id)}>
                {displayIdentity(identity, privacy)} 已{STATUS_LABEL[identity.status]}，但还绑着 {bindings.length}{' '}
                个网站，号码被回收后可能被他人用验证码登录。用「换号」把它们迁走。
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="chips">
        {(['all', 'phone', 'email'] as const).map((f) => (
          <button key={f} className={`chip ${filter === f ? 'active' : ''}`} onClick={() => setFilter(f)}>
            {f === 'all' ? '全部' : f === 'phone' ? '手机号' : '邮箱'}
          </button>
        ))}
      </div>

      <div className="card-scroller" ref={scroller}>
        {identities.map((i) => (
          <div key={i.id} data-id={i.id} className="card-slot">
            <IdentityCard
              identity={i}
              count={bindingsOf(db, i.id).length}
              privacy={privacy}
              selected={selected?.id === i.id}
              onClick={() => setSelectedId(i.id)}
            />
          </div>
        ))}
        <div className="card-slot">
          <div className="id-card add-card">
            <button onClick={() => setAdding('phone')}>
              <Icon name="phone" /> 添加手机号
            </button>
            <button onClick={() => setAdding('email')}>
              <Icon name="mail" /> 添加邮箱
            </button>
          </div>
        </div>
      </div>

      {selected && (
        <section className="panel">
          <header className="panel-head">
            <div>
              <h2>{displayIdentity(selected, privacy)}</h2>
              <p className="muted">
                {[
                  selected.label,
                  selected.kind === 'phone' ? selected.carrier : emailProvider(selected.value),
                  selected.kind === 'phone' ? selected.region : undefined,
                  selected.kind === 'phone' && selected.monthlyFee !== undefined ? `月租 ¥${selected.monthlyFee}` : undefined,
                  selected.renewDate ? `保号日 ${selected.renewDate}` : undefined,
                ]
                  .filter(Boolean)
                  .join(' · ') || (selected.kind === 'phone' ? '手机号' : '邮箱')}
              </p>
              {selected.note && <p className="note">{selected.note}</p>}
            </div>
            <div className="panel-actions">
              <button
                className="icon-btn"
                aria-label="往前移"
                disabled={position <= 0}
                onClick={() => store.dispatch({ type: 'identity/move', id: selected.id, to: position - 1 })}
              >
                <Icon name="left" />
              </button>
              <button
                className="icon-btn"
                aria-label="往后移"
                disabled={position < 0 || position >= sortedIds.length - 1}
                onClick={() => store.dispatch({ type: 'identity/move', id: selected.id, to: position + 1 })}
              >
                <Icon name="right" />
              </button>
              <button className="icon-btn" aria-label="编辑" onClick={() => setEditing(true)}>
                <Icon name="edit" />
              </button>
            </div>
          </header>

          <div className="list">
            {sortedBindings.map((b) => (
              <BindingRow key={b.id} db={db} binding={b} show="site" onClick={() => setEditBinding(b)} />
            ))}
            {sortedBindings.length === 0 && <p className="muted center pad">这个号码还没有记录任何网站。</p>}
          </div>
          <button className="btn btn-primary btn-block" onClick={() => setAddingBindings(true)}>
            <Icon name="plus" size={18} /> 添加网站 / App
          </button>
        </section>
      )}

      {adding && <IdentityForm defaultKind={adding} onClose={() => setAdding(null)} onSaved={setSelectedId} />}
      {editing && selected && (
        <IdentityForm identity={selected} onClose={() => setEditing(false)} onDeleted={() => setSelectedId(undefined)} />
      )}
      {addingBindings && selected && (
        <AddBindings identityId={selected.id} onClose={() => setAddingBindings(false)} />
      )}
      {editBinding && <BindingForm binding={editBinding} onClose={() => setEditBinding(null)} />}
    </div>
  );
}
