import type { CSSProperties } from 'react';
import { daysUntil, displayIdentity, emailProvider, initialOf } from '../model/format';
import { CARD_COLORS, STATUS_LABEL, type Identity } from '../model/types';

interface Props {
  identity: Identity;
  index: number;
  count: number;
  privacy: boolean;
  selected?: boolean;
  onClick?: () => void;
}

/** SIM 卡金属触点 */
function SimChip() {
  return (
    <svg className="sim-chip" viewBox="0 0 48 38" aria-hidden="true">
      <defs>
        <linearGradient id="chip-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f3dfa2" />
          <stop offset=".5" stopColor="#d4b064" />
          <stop offset="1" stopColor="#f0d692" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="46" height="36" rx="6" fill="url(#chip-gold)" stroke="#9c7b33" strokeWidth="1" />
      <path
        d="M1 13h14M1 25h14M33 13h14M33 25h14M15 1v36M33 1v36M15 19h18"
        fill="none"
        stroke="#9c7b33"
        strokeWidth="1"
        opacity=".8"
      />
      <rect x="19" y="8" width="10" height="7" rx="2" fill="none" stroke="#9c7b33" strokeWidth="1" opacity=".7" />
    </svg>
  );
}

/** 邮戳：双圈 + 日期 + 波浪注销线 */
function Postmark({ date, text }: { date: string; text: string }) {
  return (
    <svg className="postmark" viewBox="0 0 150 70" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M0 22c8-5 16 5 24 0s16 5 24 0 16 5 24 0" />
        <path d="M0 35c8-5 16 5 24 0s16 5 24 0 16 5 24 0" />
        <path d="M0 48c8-5 16 5 24 0s16 5 24 0 16 5 24 0" />
        <circle cx="112" cy="35" r="31" />
        <circle cx="112" cy="35" r="25" />
      </g>
      <text x="112" y="31" textAnchor="middle" className="postmark-text">
        {text}
      </text>
      <text x="112" y="45" textAnchor="middle" className="postmark-date">
        {date}
      </text>
    </svg>
  );
}

export function IdentityCard({ identity, index, count, privacy, selected, onClick }: Props) {
  const [base, ink] = CARD_COLORS[identity.color] ?? CARD_COLORS.ocean;
  const isPhone = identity.kind === 'phone';
  const days = isPhone && identity.renewDate ? daysUntil(identity.renewDate) : undefined;
  const provider = isPhone ? undefined : emailProvider(identity.value);
  const title = isPhone ? identity.carrier || '手机号' : provider || '邮箱';
  const created = new Date(identity.createdAt);
  const dateText = `${created.getFullYear()}.${String(created.getMonth() + 1).padStart(2, '0')}`;
  const style = { '--c': base, '--c-ink': ink } as CSSProperties;

  const renewText =
    days === undefined ? undefined : days < 0 ? `保号已过期 ${-days} 天` : days === 0 ? '今天保号' : `${days} 天后保号`;

  return (
    <button
      type="button"
      className={`id-card kind-${identity.kind} status-${identity.status} ${selected ? 'selected' : ''}`}
      style={style}
      onClick={onClick}
      aria-pressed={selected}
    >
      <div className="card-strip">
        <div className="card-strip-text">
          <span className="card-kicker">
            {title}
            {identity.label && <em>{identity.label}</em>}
          </span>
          <span className="card-value">{displayIdentity(identity, privacy)}</span>
        </div>
        {isPhone ? (
          <span className="card-no">No.{String(index + 1).padStart(2, '0')}</span>
        ) : (
          <span className="stamp">
            <span>{initialOf(provider ?? '邮')}</span>
          </span>
        )}
      </div>

      <div className="card-body">
        {isPhone ? (
          <>
            <SimChip />
            <span className="sim-meta">
              {identity.simType === 'esim' ? 'eSIM' : identity.simType === 'physical' ? '实体卡' : 'SIM'}
              {identity.region && <> · {identity.region}</>}
            </span>
          </>
        ) : (
          <Postmark date={dateText} text="收录" />
        )}
      </div>

      <div className="card-foot">
        <span>
          绑定 <b>{count}</b> 个网站
        </span>
        {renewText ? (
          <span className={days !== undefined && days <= 7 ? 'due' : ''}>{renewText}</span>
        ) : (
          isPhone && identity.monthlyFee !== undefined && <span>月租 ¥{identity.monthlyFee}</span>
        )}
      </div>

      {identity.status !== 'active' && <span className="rubber-stamp">{STATUS_LABEL[identity.status]}</span>}
    </button>
  );
}
