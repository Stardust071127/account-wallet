import { daysUntil, displayIdentity, emailProvider } from '../model/format';
import { CARD_COLORS, STATUS_LABEL, type Identity } from '../model/types';

interface Props {
  identity: Identity;
  count: number;
  privacy: boolean;
  selected?: boolean;
  onClick?: () => void;
}

function SimChip() {
  return (
    <svg className="sim-chip" viewBox="0 0 44 34" aria-hidden="true">
      <rect x="1" y="1" width="42" height="32" rx="6" />
      <path d="M1 12h12M1 22h12M31 12h12M31 22h12M13 1v32M31 1v32M13 17h18" />
    </svg>
  );
}

export function IdentityCard({ identity, count, privacy, selected, onClick }: Props) {
  const [from, to] = CARD_COLORS[identity.color] ?? CARD_COLORS.ocean;
  const isPhone = identity.kind === 'phone';
  const days = isPhone && identity.renewDate ? daysUntil(identity.renewDate) : undefined;
  const title = isPhone ? identity.carrier || '手机号' : emailProvider(identity.value) || '邮箱';

  return (
    <button
      type="button"
      className={`id-card ${isPhone ? 'is-phone' : 'is-email'} status-${identity.status} ${selected ? 'selected' : ''}`}
      style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
      onClick={onClick}
      aria-pressed={selected}
    >
      <div className="id-card-top">
        <span className="id-card-title">{title}</span>
        <span className="id-card-tags">
          {identity.simType === 'esim' && <span className="tag">eSIM</span>}
          {identity.status !== 'active' && <span className="tag">{STATUS_LABEL[identity.status]}</span>}
          {identity.label && <span className="tag">{identity.label}</span>}
        </span>
      </div>
      {isPhone ? <SimChip /> : <div className="id-card-at">@</div>}
      <div className="id-card-value">{displayIdentity(identity, privacy)}</div>
      <div className="id-card-bottom">
        <span>{count} 个网站 / App</span>
        {days !== undefined && (
          <span className={days <= 7 ? 'warn' : ''}>
            {days < 0 ? `保号已过期 ${-days} 天` : days === 0 ? '今天保号' : `${days} 天后保号`}
          </span>
        )}
        {isPhone && identity.region && days === undefined && <span>{identity.region}</span>}
      </div>
    </button>
  );
}
