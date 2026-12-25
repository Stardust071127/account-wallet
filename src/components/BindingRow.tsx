import { displayIdentity, maskText } from '../model/format';
import { siteById } from '../model/selectors';
import { RELATION_LABEL, type Binding, type Database } from '../model/types';
import { SiteAvatar } from './Avatar';
import { Icon } from './Icon';

interface Props {
  db: Database;
  binding: Binding;
  /** 显示网站（在号码详情里）还是显示号码（在网站详情里） */
  show: 'site' | 'identity';
  onClick?: () => void;
}

export function BindingRow({ db, binding, show, onClick }: Props) {
  const site = siteById(db, binding.siteId);
  const identity = db.identities.find((i) => i.id === binding.identityId);
  const privacy = db.settings.privacy;
  if (!site || !identity) return null;
  const account = binding.accountName && (privacy ? maskText(binding.accountName) : binding.accountName);

  return (
    <button className="row" onClick={onClick}>
      {show === 'site' ? (
        <SiteAvatar site={site} />
      ) : (
        <span className={`avatar avatar-identity kind-${identity.kind}`}>
          <Icon name={identity.kind} size={18} />
        </span>
      )}
      <span className="row-main">
        <span className="row-title">
          {show === 'site' ? site.name : displayIdentity(identity, privacy)}
          {show === 'identity' && identity.label && <em className="row-label">{identity.label}</em>}
        </span>
        {(account || binding.note) && (
          <span className="row-sub">{[account, binding.note].filter(Boolean).join(' · ')}</span>
        )}
      </span>
      <span className="row-badges">
        {binding.twoFA && (
          <span className="badge badge-ok" title="已开启两步验证">
            <Icon name="shield" size={14} /> 2FA
          </span>
        )}
        <span className={`badge badge-${binding.relation}`}>{RELATION_LABEL[binding.relation]}</span>
      </span>
    </button>
  );
}
