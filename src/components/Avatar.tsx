import { colorFromText, initialOf, isLightColor } from '../model/format';
import type { Site } from '../model/types';

/** 网站头像：做成一枚方形印章（品牌色底 + 内框 + 宋体首字），不使用任何商标图标 */
export function SiteAvatar({ site, size = 36 }: { site: Pick<Site, 'name' | 'color'>; size?: number }) {
  const color = site.color ?? colorFromText(site.name);
  return (
    <span
      className={`seal ${isLightColor(color) ? 'seal-light' : ''}`}
      style={{ width: size, height: size, fontSize: size * 0.5, background: color }}
      aria-hidden="true"
    >
      {initialOf(site.name)}
    </span>
  );
}
