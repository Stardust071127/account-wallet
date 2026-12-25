import { useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import {
  BackupError,
  encryptBackup,
  isEncryptedBackup,
  mergeDatabases,
  parseBackup,
  toPlainBackup,
} from '../model/backup';
import type { Database, Theme } from '../model/types';
import { sampleDatabase } from '../sample';
import { store, useDb } from '../store/store';
import { toast } from '../store/toast';

function download(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const today = () => new Date().toISOString().slice(0, 10);

export function SettingsView() {
  const db = useDb();
  const fileInput = useRef<HTMLInputElement>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [importText, setImportText] = useState<string | null>(null);
  const [importEncrypted, setImportEncrypted] = useState(false);
  const [importPassword, setImportPassword] = useState('');
  const [importError, setImportError] = useState('');

  const set = (patch: Partial<Database['settings']>) => store.dispatch({ type: 'settings/update', patch });

  const exportPlain = () => {
    download(`account-wallet-${today()}.json`, JSON.stringify(toPlainBackup(db), null, 2));
    setExportOpen(false);
    toast('已导出（未加密，请妥善保管）');
  };

  const exportEncrypted = async () => {
    if (password.length < 6) return toast('密码至少 6 位');
    if (password !== password2) return toast('两次输入的密码不一致');
    setBusy(true);
    try {
      const enc = await encryptBackup(db, password);
      download(`account-wallet-${today()}.enc.json`, JSON.stringify(enc, null, 2));
      toast('已导出加密备份');
      setExportOpen(false);
      setPassword('');
      setPassword2('');
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    let encrypted = false;
    try {
      encrypted = isEncryptedBackup(JSON.parse(text));
    } catch {
      /* 交给 parseBackup 报错 */
    }
    setImportText(text);
    setImportEncrypted(encrypted);
    setImportPassword('');
    setImportError('');
    if (fileInput.current) fileInput.current.value = '';
  };

  const doImport = async (mode: 'merge' | 'replace') => {
    if (!importText) return;
    setBusy(true);
    setImportError('');
    try {
      const incoming = await parseBackup(importText, importPassword || undefined);
      if (mode === 'replace' && !confirm('覆盖会用备份替换当前全部数据，确定吗？')) return;
      const next =
        mode === 'merge'
          ? mergeDatabases(store.db, incoming)
          : { ...incoming, settings: { ...incoming.settings, theme: db.settings.theme } };
      store.dispatch({ type: 'db/replace', db: next });
      toast(
        `已导入：${incoming.identities.length} 个号码，${incoming.bindings.length} 条绑定`,
        store.undo,
      );
      setImportText(null);
    } catch (e) {
      setImportError(e instanceof BackupError ? e.message : '导入失败');
    } finally {
      setBusy(false);
    }
  };

  const clearAll = async () => {
    if (!confirm('清空这台设备上的全部数据？此操作无法撤销，建议先导出备份。')) return;
    await store.reset();
    toast('已清空');
  };

  return (
    <div className="settings">
      <h2>设置</h2>

      <section className="group">
        <h3>外观与隐私</h3>
        <div className="setting">
          <span>主题</span>
          <div className="segmented small">
            {(
              [
                ['system', '跟随系统'],
                ['light', '浅色'],
                ['dark', '深色'],
              ] as [Theme, string][]
            ).map(([k, v]) => (
              <button key={k} className={db.settings.theme === k ? 'active' : ''} onClick={() => set({ theme: k })}>
                {v}
              </button>
            ))}
          </div>
        </div>
        <label className="setting">
          <span>
            隐私模式
            <small>号码和账号名打码显示，截图分享更安心</small>
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={db.settings.privacy}
            onChange={(e) => set({ privacy: e.target.checked })}
          />
        </label>
        <label className="setting">
          <span>
            保号提醒提前天数
            <small>在卡包顶部提醒即将到期的号码</small>
          </span>
          <select value={db.settings.remindDays} onChange={(e) => set({ remindDays: Number(e.target.value) })}>
            {[7, 15, 30, 60, 90].map((d) => (
              <option key={d} value={d}>
                {d} 天
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="group">
        <h3>备份与迁移</h3>
        <button className="setting setting-btn" onClick={() => setExportOpen(true)}>
          <span>
            <Icon name="download" size={18} /> 导出备份
            <small>JSON 文件，可选用密码加密（AES-256-GCM）</small>
          </span>
          <Icon name="right" size={18} />
        </button>
        <button className="setting setting-btn" onClick={() => fileInput.current?.click()}>
          <span>
            <Icon name="upload" size={18} /> 导入备份
            <small>支持合并或覆盖</small>
          </span>
          <Icon name="right" size={18} />
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => onFile(e.target.files?.[0])}
        />
      </section>

      <section className="group">
        <h3>数据</h3>
        <button
          className="setting setting-btn"
          onClick={() => {
            store.dispatch({ type: 'db/replace', db: mergeDatabases(store.db, sampleDatabase()) });
            toast('已加入示例数据', store.undo);
          }}
        >
          <span>
            载入示例数据<small>合并进当前数据，可撤销</small>
          </span>
          <Icon name="right" size={18} />
        </button>
        <button className="setting setting-btn danger" onClick={clearAll}>
          <span>
            <Icon name="trash" size={18} /> 清空全部数据
          </span>
        </button>
      </section>

      <section className="group about">
        <h3>关于</h3>
        <p>
          <Icon name="lock" size={16} /> 所有数据只保存在这台设备的浏览器里，没有服务器，也不会上传。换设备前请先导出备份。
        </p>
        <p className="muted">账号钱包 v0.1.0 · 不保存任何密码</p>
      </section>

      {exportOpen && (
        <Modal title="导出备份" onClose={() => setExportOpen(false)}>
          <div className="export-option">
            <h3>
              <Icon name="lock" size={18} /> 加密导出（推荐）
            </h3>
            <p className="muted">备份文件丢了也不怕泄露号码。忘记密码将无法恢复。</p>
            <input
              type="password"
              placeholder="设置备份密码（至少 6 位）"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
            <input
              type="password"
              placeholder="再输入一次"
              value={password2}
              onChange={(e) => setPassword2(e.target.value)}
              autoComplete="new-password"
              onKeyDown={(e) => e.key === 'Enter' && exportEncrypted()}
            />
            <button className="btn btn-primary btn-block" onClick={exportEncrypted} disabled={busy}>
              {busy ? '加密中…' : '导出加密备份'}
            </button>
          </div>
          <div className="export-option">
            <h3>明文导出</h3>
            <p className="muted">普通 JSON，任何人拿到文件都能看到你的号码。</p>
            <button className="btn btn-block" onClick={exportPlain}>
              导出明文 JSON
            </button>
          </div>
        </Modal>
      )}

      {importText !== null && (
        <Modal
          title="导入备份"
          onClose={() => setImportText(null)}
          footer={
            <>
              <button className="btn" onClick={() => doImport('replace')} disabled={busy}>
                覆盖当前数据
              </button>
              <span className="spacer" />
              <button className="btn btn-primary" onClick={() => doImport('merge')} disabled={busy}>
                {busy ? '处理中…' : '合并导入'}
              </button>
            </>
          }
        >
          {importEncrypted && (
            <label className="field">
              <span>这是加密备份，请输入密码</span>
              <input
                type="password"
                value={importPassword}
                onChange={(e) => setImportPassword(e.target.value)}
                autoComplete="current-password"
                onKeyDown={(e) => e.key === 'Enter' && doImport('merge')}
              />
            </label>
          )}
          <p className="muted">
            「合并」会保留现有数据，只加入新的号码和绑定（同一个号码自动识别）；「覆盖」会用备份替换全部数据。
          </p>
          {importError && <p className="field-error">{importError}</p>}
        </Modal>
      )}
    </div>
  );
}
