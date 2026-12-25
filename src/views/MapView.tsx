import { useLayoutEffect, useRef, useState } from 'react';
import { SiteAvatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { displayIdentity } from '../model/format';
import { sortedIdentities, usedSites } from '../model/selectors';
import type { CSSProperties } from 'react';
import { CARD_COLORS, type Site } from '../model/types';
import { useDb } from '../store/store';

type Active = { side: 'identity' | 'site'; id: string } | null;

interface Line {
  key: string;
  d: string;
  color: string;
  lit: boolean;
}

/** 关系图：左边号码，右边网站，自动连线。点一个节点高亮它的连线，再点「只看它」聚焦。 */
export function MapView() {
  const db = useDb();
  const [active, setActive] = useState<Active>(null);
  const [focus, setFocus] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const privacy = db.settings.privacy;

  const connected = new Set<string>();
  if (active) {
    for (const b of db.bindings) {
      if (active.side === 'identity' && b.identityId === active.id) connected.add(b.siteId);
      if (active.side === 'site' && b.siteId === active.id) connected.add(b.identityId);
    }
  }

  const rank = (on: boolean) => (on ? 0 : 1);
  let identities = sortedIdentities(db).filter((i) => db.bindings.some((b) => b.identityId === i.id));
  let sites: Site[] = usedSites(db).map((u) => u.site);
  if (active?.side === 'identity') {
    sites = [...sites].sort((a, b) => rank(connected.has(a.id)) - rank(connected.has(b.id)));
    if (focus) {
      sites = sites.filter((s) => connected.has(s.id));
      identities = identities.filter((i) => i.id === active.id);
    }
  } else if (active?.side === 'site') {
    identities = [...identities].sort((a, b) => rank(connected.has(a.id)) - rank(connected.has(b.id)));
    if (focus) {
      identities = identities.filter((i) => connected.has(i.id));
      sites = sites.filter((s) => s.id === active.id);
    }
  }

  const layoutKey = `${identities.map((i) => i.id).join()}|${sites.map((s) => s.id).join()}|${active?.id}|${db.bindings.length}`;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const compute = () => {
      const base = el.getBoundingClientRect();
      const anchor = (key: string, side: 'left' | 'right') => {
        const node = el.querySelector<HTMLElement>(`[data-node="${key}"]`);
        if (!node) return null;
        const r = node.getBoundingClientRect();
        return { x: (side === 'right' ? r.right : r.left) - base.left, y: r.top + r.height / 2 - base.top };
      };
      const out: Line[] = [];
      for (const b of db.bindings) {
        const a = anchor(`i:${b.identityId}`, 'right');
        const z = anchor(`s:${b.siteId}`, 'left');
        if (!a || !z) continue;
        const identity = db.identities.find((i) => i.id === b.identityId);
        const mid = (a.x + z.x) / 2;
        const lit =
          !active ||
          (active.side === 'identity' && b.identityId === active.id) ||
          (active.side === 'site' && b.siteId === active.id);
        out.push({
          key: b.id,
          d: `M${a.x},${a.y} C${mid},${a.y} ${mid},${z.y} ${z.x},${z.y}`,
          color: (CARD_COLORS[identity?.color ?? 'ocean'] ?? CARD_COLORS.ocean)[0],
          lit,
        });
      }
      // 高亮的线画在最上层
      out.sort((x, y) => Number(x.lit) - Number(y.lit));
      setLines(out);
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
    // layoutKey 涵盖了影响布局的全部状态
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutKey, privacy]);

  const pick = (side: 'identity' | 'site', id: string) => {
    if (active?.side === side && active.id === id) {
      setActive(null);
      setFocus(false);
    } else {
      setActive({ side, id });
    }
  };

  if (db.bindings.length === 0) {
    return <p className="muted center pad">添加几条绑定后，这里会画出号码和网站之间的关系。</p>;
  }

  return (
    <div className="map-view">
      <div className="section-head">
        <h2>关系图</h2>
        {active && (
          <div className="map-actions">
            <button className={`chip ${focus ? 'active' : ''}`} onClick={() => setFocus((f) => !f)}>
              只看它
            </button>
            <button
              className="chip"
              onClick={() => {
                setActive(null);
                setFocus(false);
              }}
            >
              <Icon name="x" size={14} /> 取消选择
            </button>
          </div>
        )}
      </div>
      <p className="muted hint">左边是号码，右边是网站，每根线是一条绑定。点一下高亮，双击只看它。</p>
      <div className="map" ref={box}>
        <svg className="map-lines" aria-hidden="true">
          {lines.map((l) => (
            <path
              key={l.key}
              d={l.d}
              className={l.lit ? (active ? 'lit active' : 'lit') : 'dim'}
              style={{ stroke: active && l.lit ? 'var(--accent)' : l.color }}
              strokeWidth={active && l.lit ? 2 : 1.3}
            />
          ))}
        </svg>
        <div className="map-col">
          {identities.map((i) => {
            const on = active?.side === 'identity' ? active.id === i.id : !active || connected.has(i.id);
            const [base] = CARD_COLORS[i.color] ?? CARD_COLORS.ocean;
            return (
              <button
                key={i.id}
                data-node={`i:${i.id}`}
                className={`map-node map-identity ${on ? '' : 'faded'} ${active?.id === i.id ? 'current' : ''}`}
                style={{ '--c': base } as CSSProperties}
                onClick={() => pick('identity', i.id)}
                onDoubleClick={() => {
                  setActive({ side: 'identity', id: i.id });
                  setFocus(true);
                }}
              >
                <Icon name={i.kind} size={14} />
                <span>{i.label || displayIdentity(i, privacy)}</span>
              </button>
            );
          })}
        </div>
        <div className="map-col map-col-right">
          {sites.map((s) => {
            const on = active?.side === 'site' ? active.id === s.id : !active || connected.has(s.id);
            return (
              <button
                key={s.id}
                data-node={`s:${s.id}`}
                className={`map-node map-site ${on ? '' : 'faded'} ${active?.id === s.id ? 'current' : ''}`}
                onClick={() => pick('site', s.id)}
                onDoubleClick={() => {
                  setActive({ side: 'site', id: s.id });
                  setFocus(true);
                }}
              >
                <SiteAvatar site={s} size={22} />
                <span>{s.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
