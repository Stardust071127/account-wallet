import { useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { guessCarrier, isValidEmail, isValidPhone, uid } from '../model/format';
import { DuplicateIdentityError } from '../model/reducer';
import { bindingsOf } from '../model/selectors';
import {
  CARD_COLORS,
  CARD_COLOR_NAMES,
  CARRIERS,
  STATUS_LABEL,
  type Identity,
  type IdentityKind,
  type IdentityStatus,
  type SimType,
} from '../model/types';
import { store } from '../store/store';
import { toast } from '../store/toast';

interface Props {
  identity?: Identity;
  defaultKind?: IdentityKind;
  onClose: () => void;
  onSaved?: (id: string) => void;
  onDeleted?: () => void;
}

export function IdentityForm({ identity, defaultKind = 'phone', onClose, onSaved, onDeleted }: Props) {
  const editing = !!identity;
  const [kind, setKind] = useState<IdentityKind>(identity?.kind ?? defaultKind);
  const [value, setValue] = useState(identity?.value ?? '');
  const [label, setLabel] = useState(identity?.label ?? '');
  const [color, setColor] = useState(identity?.color ?? (defaultKind === 'phone' ? 'ocean' : 'violet'));
  const [status, setStatus] = useState<IdentityStatus>(identity?.status ?? 'active');
  const [carrier, setCarrier] = useState(identity?.carrier ?? '');
  const [carrierTouched, setCarrierTouched] = useState(editing);
  const [region, setRegion] = useState(identity?.region ?? '');
  const [simType, setSimType] = useState<SimType | ''>(identity?.simType ?? '');
  const [monthlyFee, setMonthlyFee] = useState(identity?.monthlyFee?.toString() ?? '');
  const [renewDate, setRenewDate] = useState(identity?.renewDate ?? '');
  const [note, setNote] = useState(identity?.note ?? '');
  const [error, setError] = useState('');

  const onValueChange = (v: string) => {
    setValue(v);
    setError('');
    if (kind === 'phone' && !carrierTouched) setCarrier(guessCarrier(v) ?? '');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (kind === 'email' ? !isValidEmail(value) : !isValidPhone(value)) {
      setError(kind === 'email' ? '邮箱格式不对' : '手机号格式不对');
      return;
    }
    const fee = parseFloat(monthlyFee);
    const input = {
      kind,
      value,
      label: label.trim() || undefined,
      color,
      status,
      note: note.trim() || undefined,
      carrier: kind === 'phone' ? carrier || undefined : undefined,
      region: kind === 'phone' ? region.trim() || undefined : undefined,
      simType: kind === 'phone' ? simType || undefined : undefined,
      monthlyFee: kind === 'phone' && Number.isFinite(fee) && fee >= 0 ? fee : undefined,
      renewDate: kind === 'phone' ? renewDate || undefined : undefined,
    };
    try {
      if (identity) {
        store.dispatch({ type: 'identity/update', id: identity.id, patch: input });
        toast('已保存');
        onSaved?.(identity.id);
      } else {
        const id = uid();
        store.dispatch({ type: 'identity/add', id, input });
        toast(kind === 'phone' ? '已添加手机号' : '已添加邮箱');
        onSaved?.(id);
      }
      onClose();
    } catch (err) {
      if (err instanceof DuplicateIdentityError) setError('这个号码已经添加过了');
      else throw err;
    }
  };

  const remove = () => {
    if (!identity) return;
    const n = bindingsOf(store.db, identity.id).length;
    if (n > 0 && !confirm(`删除后，它的 ${n} 条绑定记录也会一起删除。确定删除？`)) return;
    store.dispatch({ type: 'identity/remove', id: identity.id });
    toast('已删除', store.undo);
    onDeleted?.();
    onClose();
  };

  return (
    <Modal
      title={editing ? '编辑' : kind === 'phone' ? '添加手机号' : '添加邮箱'}
      onClose={onClose}
      footer={
        <>
          {editing && (
            <button type="button" className="btn btn-danger-ghost" onClick={remove}>
              <Icon name="trash" size={18} /> 删除
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            取消
          </button>
          <button type="submit" form="identity-form" className="btn btn-primary">
            保存
          </button>
        </>
      }
    >
      <form id="identity-form" className="form" onSubmit={submit}>
        {!editing && (
          <div className="segmented" role="tablist">
            {(['phone', 'email'] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={kind === k}
                className={kind === k ? 'active' : ''}
                onClick={() => {
                  setKind(k);
                  setError('');
                  setColor(k === 'phone' ? 'ocean' : 'violet');
                }}
              >
                <Icon name={k} size={16} /> {k === 'phone' ? '手机号' : '邮箱'}
              </button>
            ))}
          </div>
        )}

        <label className="field">
          <span>{kind === 'phone' ? '手机号' : '邮箱地址'}</span>
          <input
            value={value}
            onChange={(e) => onValueChange(e.target.value)}
            inputMode={kind === 'phone' ? 'tel' : 'email'}
            type={kind === 'phone' ? 'tel' : 'email'}
            placeholder={kind === 'phone' ? '138 0000 0000' : 'name@example.com'}
            autoComplete="off"
            required
          />
          {error && <em className="field-error">{error}</em>}
        </label>

        <div className="field-row">
          <label className="field">
            <span>备注名</span>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={kind === 'phone' ? '主力号 / 副卡' : '工作 / 注册专用'}
              maxLength={20}
            />
          </label>
          <label className="field">
            <span>状态</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as IdentityStatus)}>
              {Object.entries(STATUS_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>

        {kind === 'phone' && (
          <>
            <div className="field-row">
              <label className="field">
                <span>运营商</span>
                <select
                  value={carrier}
                  onChange={(e) => {
                    setCarrier(e.target.value);
                    setCarrierTouched(true);
                  }}
                >
                  <option value="">未填写</option>
                  {CARRIERS.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>归属地</span>
                <input value={region} onChange={(e) => setRegion(e.target.value)} placeholder="如 广东深圳" maxLength={20} />
              </label>
            </div>
            <div className="field-row">
              <label className="field">
                <span>卡类型</span>
                <select value={simType} onChange={(e) => setSimType(e.target.value as SimType | '')}>
                  <option value="">未填写</option>
                  <option value="physical">实体卡</option>
                  <option value="esim">eSIM</option>
                </select>
              </label>
              <label className="field">
                <span>月租（元）</span>
                <input
                  value={monthlyFee}
                  onChange={(e) => setMonthlyFee(e.target.value)}
                  inputMode="decimal"
                  placeholder="8"
                />
              </label>
            </div>
            <label className="field">
              <span>下次保号 / 续费日期</span>
              <input type="date" value={renewDate} onChange={(e) => setRenewDate(e.target.value)} />
              <small>到期前会在卡包顶部提醒，避免号码停机后被回收、二次放号。</small>
            </label>
          </>
        )}

        <div className="field">
          <span>卡片颜色</span>
          <div className="swatches">
            {Object.entries(CARD_COLORS).map(([key, [base]]) => (
              <button
                key={key}
                type="button"
                className={`swatch ${color === key ? 'active' : ''}`}
                style={{ background: base }}
                onClick={() => setColor(key)}
                aria-label={CARD_COLOR_NAMES[key]}
                aria-pressed={color === key}
                title={CARD_COLOR_NAMES[key]}
              >
                <span>{CARD_COLOR_NAMES[key]}</span>
              </button>
            ))}
          </div>
        </div>

        <label className="field">
          <span>备注</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} />
        </label>
      </form>
    </Modal>
  );
}
