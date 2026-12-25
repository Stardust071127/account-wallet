import { useEffect, useState } from 'react';
import { BindingRow } from '../components/BindingRow';
import { Icon } from '../components/Icon';
import { IdentityCard } from '../components/IdentityCard';
import { AddBindings } from '../forms/AddBindings';
import { BindingForm } from '../forms/BindingForm';
import { IdentityForm } from '../forms/IdentityForm';
import { displayIdentity, emailProvider } from '../model/format';
import { bindingsOf, orphanedBindings, renewalReminders, siteById, sortedIdentities, stats } from '../model/selectors';
import { RELATION_LABEL, STATUS_LABEL, type Binding, type IdentityKind, type Relation } from '../model/types';
import { store, useDb } from '../store/store';
import { toast } from '../store/toast';
import { sampleDatabase } from '../sample';

type Filter = 'all' | IdentityKind;

/** 空状态插画：一封信 + 一张 SIM 卡 */
function EmptyArt() {
  return (
    <svg className="empty-art" viewBox="0 0 220 150" aria-hidden="true">
      <g transform="rotate(-6 90 80)">
        <rect x="20" y="30" width="140" height="92" rx="4" className="art-paper" />
        <path d="M20 34l70 48 70-48" className="art-line" />
        <rect x="124" y="40" width="26" height="30" className="art-stamp" />
        <circle cx="118" cy="72" r="13" className="art-mark" />
      </g>
      <g transform="rotate(8 160 95)">
        <path d="M120 60h62l14 14v58a4 4 0 0 1-4 4h-72a4 4 0 0 1-4-4V64a4 4 0 0 1 4-4Z" className="art-sim" />
        <rect x="132" y="84" width="28" height="22" rx="4" className="art-chip" />
      </g>
    </svg>
  );
}

export function WalletView({ focusId, onFocused }: { focusId?: string; onFocused?: () => void }) {
  const db = useDb();
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const [adding, setAdding] = useState<IdentityKind | null>(null);
  const [editing, setEditing] = useState(false);
  const [addingBindings, setAddingBindings] = useState(false);
  const [editBinding, setEditBinding] = useState<Binding | null>(null);

  const all = sortedIdentities(db);
  const identities = all.filter((i) => filter === 'all' || i.kind === filter);
  const selected = identities.find((i) => i.id === selectedId) ?? identities[0];
  const privacy = db.settings.privacy;

  // 从搜索结果跳转过来时选中对应的卡
  useEffect(() => {
    if (!focusId) return;
    setFilter('all');
    setSelectedId(focusId);
    onFocused?.();
  }, [focusId, onFocused]);

  if (db.identities.length === 0) {
    return (
      <div className="empty-state">
        <EmptyArt />
        <h2>给每个号码建一份档案</h2>
        <p>添加你的手机号和邮箱，再点选它们注册、绑定过的网站和 App。哪天要换号、注销，翻开就知道该改哪些。</p>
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
          先翻翻示例档案 →
        </button>
        <p className="fine-print">
          <Icon name="lock" size={14} /> 数据只存在这台设备上，没有服务器
        </p>
        {adding && <IdentityForm defaultKind={adding} onClose={() => setAdding(null)} onSaved={setSelectedId} />}
      </div>
    );
  }

  const s = stats(db);
  const reminders = renewalReminders(db);
  const orphans = orphanedBindings(db);
  const bindings = selected ? bindingsOf(db, selected.id) : [];
  const position = selected ? all.findIndex((i) => i.id === selected.id) : -1;

  // 按关系分组：注册登录 > 安全绑定 > 找回用
  const groups = (['login', 'bound', 'recovery'] as Relation[])
    .map((relation) => ({
      relation,
      items: bindings
        .filter((b) => b.relation === relation)
        .sort((a, b) =>
          (siteById(db, a.siteId)?.name ?? '').localeCompare(siteById(db, b.siteId)?.name ?? '', 'zh-CN'),
        ),
    }))
    .filter((g) => g.items.length > 0);

  const fee = s.monthlyFee % 1 ? s.monthlyFee.toFixed(1) : String(s.monthlyFee);

  return (
    <div className="wallet">
      {(reminders.length > 0 || orphans.length > 0) && (
        <div className="slips">
          {reminders.map(({ identity, days }) => (
            <button key={identity.id} className="slip slip-warn" onClick={() => setSelectedId(identity.id)}>
              <span className="slip-tag">保号</span>
              <span>
                <b className="mono">{displayIdentity(identity, privacy)}</b>
                {days < 0 ? ` 已过期 ${-days} 天，尽快充值` : days === 0 ? ' 今天到期' : ` 还有 ${days} 天到期`}
              </span>
            </button>
          ))}
          {orphans.map(({ identity, bindings }) => (
            <button key={identity.id} className="slip slip-danger" onClick={() => setSelectedId(identity.id)}>
              <span className="slip-tag">风险</span>
              <span>
                <b className="mono">{displayIdentity(identity, privacy)}</b> 已{STATUS_LABEL[identity.status]}，还绑着{' '}
                {bindings.length} 个网站。号码被回收后，新机主可能用验证码登录。
              </span>
            </button>
          ))}
        </div>
      )}

      <div className="wallet-grid">
        <aside className="deck-col">
          <div className="tabs-line">
            {(['all', 'phone', 'email'] as const).map((f) => (
              <button key={f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>
                {f === 'all' ? '全部' : f === 'phone' ? '手机号' : '邮箱'}
                <sup>{f === 'all' ? all.length : all.filter((i) => i.kind === f).length}</sup>
              </button>
            ))}
          </div>

          <div className="deck">
            {identities.map((i) => (
              <div key={i.id} className={`deck-slot ${selected?.id === i.id ? 'open' : ''}`}>
                <IdentityCard
                  identity={i}
                  index={all.indexOf(i)}
                  count={bindingsOf(db, i.id).length}
                  privacy={privacy}
                  selected={selected?.id === i.id}
                  onClick={() => setSelectedId(i.id)}
                />
              </div>
            ))}
            <div className="deck-add">
              <button onClick={() => setAdding('phone')}>
                <Icon name="plus" size={16} /> 手机号
              </button>
              <button onClick={() => setAdding('email')}>
                <Icon name="plus" size={16} /> 邮箱
              </button>
            </div>
          </div>
        </aside>

        <section className="ledger">
          <dl className="tally">
            <div>
              <dt>手机号</dt>
              <dd>{s.phones}</dd>
            </div>
            <div>
              <dt>邮箱</dt>
              <dd>{s.emails}</dd>
            </div>
            <div>
              <dt>网站</dt>
              <dd>{s.sites}</dd>
            </div>
            <div>
              <dt>月租</dt>
              <dd>
                <small>¥</small>
                {fee}
              </dd>
            </div>
          </dl>

          {selected ? (
            <>
              <header className="ledger-head">
                <div className="ledger-title">
                  <span className="kicker">
                    {selected.kind === 'phone' ? selected.carrier || '手机号' : emailProvider(selected.value) || '邮箱'}
                    {selected.label && <> · {selected.label}</>}
                    {selected.status !== 'active' && <span className="tag-stamp">{STATUS_LABEL[selected.status]}</span>}
                  </span>
                  <h2 className="mono">{displayIdentity(selected, privacy)}</h2>
                  <p className="meta">
                    {[
                      selected.kind === 'phone' ? selected.region : undefined,
                      selected.kind === 'phone' && selected.monthlyFee !== undefined
                        ? `月租 ¥${selected.monthlyFee}`
                        : undefined,
                      selected.renewDate ? `保号日 ${selected.renewDate}` : undefined,
                      `${bindings.length} 条绑定`,
                    ]
                      .filter(Boolean)
                      .join('　')}
                  </p>
                </div>
                <div className="ledger-actions">
                  <button
                    className="icon-btn"
                    aria-label="上移"
                    title="上移"
                    disabled={position <= 0}
                    onClick={() => store.dispatch({ type: 'identity/move', id: selected.id, to: position - 1 })}
                  >
                    <Icon name="up" />
                  </button>
                  <button
                    className="icon-btn"
                    aria-label="下移"
                    title="下移"
                    disabled={position < 0 || position >= all.length - 1}
                    onClick={() => store.dispatch({ type: 'identity/move', id: selected.id, to: position + 1 })}
                  >
                    <Icon name="down" />
                  </button>
                  <button className="icon-btn" aria-label="编辑" title="编辑" onClick={() => setEditing(true)}>
                    <Icon name="edit" />
                  </button>
                </div>
              </header>
              {selected.note && <p className="note">{selected.note}</p>}

              {groups.map((g) => (
                <div key={g.relation} className="ledger-group">
                  <h3>
                    {RELATION_LABEL[g.relation]}
                    <span>{g.items.length}</span>
                  </h3>
                  <div className="list">
                    {g.items.map((b) => (
                      <BindingRow key={b.id} db={db} binding={b} show="site" hideRelation onClick={() => setEditBinding(b)} />
                    ))}
                  </div>
                </div>
              ))}
              {groups.length === 0 && <p className="blank-line">这一页还是空的，记下它绑定过的第一个网站吧。</p>}

              <button className="btn btn-primary btn-block" onClick={() => setAddingBindings(true)}>
                <Icon name="plus" size={18} /> 登记网站 / App
              </button>
            </>
          ) : (
            <p className="blank-line">这一类还没有号码。</p>
          )}
        </section>
      </div>

      {adding && <IdentityForm defaultKind={adding} onClose={() => setAdding(null)} onSaved={setSelectedId} />}
      {editing && selected && (
        <IdentityForm identity={selected} onClose={() => setEditing(false)} onDeleted={() => setSelectedId(undefined)} />
      )}
      {addingBindings && selected && <AddBindings identityId={selected.id} onClose={() => setAddingBindings(false)} />}
      {editBinding && <BindingForm binding={editBinding} onClose={() => setEditBinding(null)} />}
    </div>
  );
}
