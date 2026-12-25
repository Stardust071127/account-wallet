import { colorFromText, initialOf } from '../model/format';
import type { Site } from '../model/types';

export function SiteAvatar({ site, size = 36 }: { site: Pick<Site, 'name' | 'color'>; size?: number }) {
  return (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.44,
        borderRadius: size * 0.28,
        background: site.color ?? colorFromText(site.name),
      }}
      aria-hidden="true"
    >
      {initialOf(site.name)}
    </span>
  );
}
