import { useState } from 'react';
import { SiteAvatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { displayIdentity } from '../model/format';
import { siteById, sortedIdentities } from '../model/selectors';
import { RELATION_LABEL, type Binding, type Relation } from '../model/types';
import { store, useDb } from '../store/store';
import { toast } from '../store/toast';

export function BindingForm({ binding, onClose }: { binding: Binding; onClose: () => void }) {
  const db = useDb();
  const site = siteById(db, binding.siteId);
  const [identityId, setIdentityId] = useState(binding.identityId);
  const [accountName, setAccountName] = useState(binding.accountName ?? '');
  const [relation, setRelation] = useState<Relation>(binding.relation);
  const [twoFA, setTwoFA] = useState(!!binding.twoFA);
  const [note, setNote] = useState(binding.note ?? '');

  const save = () => {
    store.dispatch({
      type: 'binding/update',
      id: binding.id,
      patch: { identityId, accountName, relation, twoFA: twoFA || undefined, note: note.trim() || undefined },
    });
    toast('已保存');
    onClose();
  };

  const remove = () => {
    store.dispatch({ type: 'binding/remove', id: binding.id });
    toast('已删除绑定', store.undo);
    onClose();
  };

  return (
    <Modal
      title="编辑绑定"
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-danger-ghost" onClick={remove}>
            <Icon name="trash" size={18} /> 删除
          </button>
          <span className="spacer" />
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button className="btn btn-primary" onClick={save}>
            保存
          </button>
        </>
      }
    >
      {site && (
        <div className="binding-head">
          <SiteAvatar site={site} size={44} />
          <div>
            <strong>{site.name}</strong>
            {site.domain && <div className="muted">{site.domain}</div>}
          </div>
        </div>
      )}
      <label className="field">
        <span>号码</span>
        <select value={identityId} onChange={(e) => setIdentityId(e.target.value)}>
          {sortedIdentities(db).map((i) => (
            <option key={i.id} value={i.id}>
              {displayIdentity(i, db.settings.privacy)}
              {i.label ? `（${i.label}）` : ''}
            </option>
          ))}
        </select>
      </label>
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
        <span>账号名 / 昵称</span>
        <input value={accountName} onChange={(e) => setAccountName(e.target.value)} maxLength={60} />
      </label>
      <label className="check">
        <input type="checkbox" checked={twoFA} onChange={(e) => setTwoFA(e.target.checked)} />
        已开启两步验证
      </label>
      <label className="field">
        <span>备注</span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} />
      </label>
    </Modal>
  );
}
