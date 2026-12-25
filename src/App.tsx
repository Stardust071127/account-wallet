import { useCallback, useEffect, useState } from 'react';
import { BindingRow } from './components/BindingRow';
import { Icon, type IconName } from './components/Icon';
import { BindingForm } from './forms/BindingForm';
import { displayIdentity } from './model/format';
import { search } from './model/selectors';
import type { Binding } from './model/types';
import { store, useDb, useLoaded } from './store/store';
import { dismissToast, useToast } from './store/toast';
import { MapView } from './views/MapView';
import { MigrateView } from './views/MigrateView';
import { SettingsView } from './views/SettingsView';
import { SitesView } from './views/SitesView';
import { WalletView } from './views/WalletView';

type Tab = 'wallet' | 'sites' | 'map' | 'migrate' | 'settings';

const TABS: { key: Tab; label: string; icon: IconName }[] = [
  { key: 'wallet', label: '卡包', icon: 'wallet' },
  { key: 'sites', label: '网站', icon: 'globe' },
  { key: 'map', label: '关系图', icon: 'map' },
  { key: 'migrate', label: '换号', icon: 'swap' },
  { key: 'settings', label: '设置', icon: 'settings' },
];

function useTheme(theme: 'system' | 'light' | 'dark') {
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', dark ? '#0f1115' : '#f4f5f7'));
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
}

function Toast() {
  const t = useToast();
  if (!t) return null;
  return (
    <div className="toast" role="status" key={t.id}>
      <span>{t.message}</span>
      {t.undo && (
        <button
          onClick={() => {
            t.undo!();
            dismissToast();
          }}
        >
          <Icon name="undo" size={16} /> 撤销
        </button>
      )}
    </div>
  );
}

export function App() {
  const db = useDb();
  const loaded = useLoaded();
  const [tab, setTab] = useState<Tab>(() => {
    const h = location.hash.slice(1) as Tab;
    return TABS.some((t) => t.key === h) ? h : 'wallet';
  });
  const [query, setQuery] = useState('');
  const [focusId, setFocusId] = useState<string | undefined>();
  const [editBinding, setEditBinding] = useState<Binding | null>(null);
  useTheme(db.settings.theme);

  useEffect(() => {
    if (location.hash !== `#${tab}`) history.replaceState(null, '', `#${tab}`);
    window.scrollTo({ top: 0 });
  }, [tab]);

  // 地址栏里改 hash（或浏览器前进 / 后退）时同步切换页面
  useEffect(() => {
    const onHash = () => {
      const h = location.hash.slice(1) as Tab;
      if (TABS.some((t) => t.key === h)) setTab(h);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const clearFocus = useCallback(() => setFocusId(undefined), []);

  if (!loaded) return <div className="splash" />;

  const results = query.trim() ? search(db, query) : null;
  const privacy = db.settings.privacy;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img src="./icon.svg" alt="" width={28} height={28} />
          <span>账号钱包</span>
        </div>
        <nav className="tabs-desktop">
          {TABS.map((t) => (
            <button key={t.key} className={tab === t.key ? 'active' : ''} onClick={() => setTab(t.key)}>
              <Icon name={t.icon} size={18} /> {t.label}
            </button>
          ))}
        </nav>
        <div className="search-box topbar-search">
          <Icon name="search" size={18} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜号码、网站、账号名"
            aria-label="搜索"
            onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
          />
          {query && (
            <button className="icon-btn" onClick={() => setQuery('')} aria-label="清除">
              <Icon name="x" size={16} />
            </button>
          )}
        </div>
        <button
          className="icon-btn"
          onClick={() => store.dispatch({ type: 'settings/update', patch: { privacy: !privacy } })}
          aria-label={privacy ? '关闭隐私模式' : '开启隐私模式'}
          title={privacy ? '关闭隐私模式' : '开启隐私模式'}
        >
          <Icon name={privacy ? 'eyeOff' : 'eye'} />
        </button>
      </header>

      <main className="content">
        {results ? (
          <div className="search-results">
            <div className="section-head">
              <h2>搜索「{query.trim()}」</h2>
            </div>
            {results.identities.length > 0 && (
              <div className="list card-list">
                {results.identities.map((i) => (
                  <button
                    key={i.id}
                    className="row"
                    onClick={() => {
                      setQuery('');
                      setTab('wallet');
                      setFocusId(i.id);
                    }}
                  >
                    <span className={`avatar avatar-identity kind-${i.kind}`}>
                      <Icon name={i.kind} size={18} />
                    </span>
                    <span className="row-main">
                      <span className="row-title">{displayIdentity(i, privacy)}</span>
                      {i.label && <span className="row-sub">{i.label}</span>}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {results.bindings.length > 0 && (
              <div className="list card-list">
                {results.bindings.map((b) => (
                  <BindingRow key={b.id} db={db} binding={b} show="site" onClick={() => setEditBinding(b)} />
                ))}
              </div>
            )}
            {results.identities.length === 0 && results.bindings.length === 0 && (
              <p className="muted center pad">没有找到相关记录</p>
            )}
          </div>
        ) : (
          <>
            {tab === 'wallet' && <WalletView focusId={focusId} onFocused={clearFocus} />}
            {tab === 'sites' && <SitesView />}
            {tab === 'map' && <MapView />}
            {tab === 'migrate' && <MigrateView />}
            {tab === 'settings' && <SettingsView />}
          </>
        )}
      </main>

      <nav className="tabbar">
        {TABS.map((t) => (
          <button
            key={t.key}
            className={tab === t.key && !results ? 'active' : ''}
            onClick={() => {
              setQuery('');
              setTab(t.key);
            }}
          >
            <Icon name={t.icon} size={22} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      {editBinding && <BindingForm binding={editBinding} onClose={() => setEditBinding(null)} />}
      <Toast />
    </div>
  );
}
