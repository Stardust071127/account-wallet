import type { Identity } from './types';

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** 只保留数字和开头的 + */
function cleanPhone(raw: string): string {
  const trimmed = raw.trim();
  const plus = trimmed.startsWith('+') ? '+' : '';
  return plus + trimmed.replace(/\D/g, '');
}

/** 用于比较和去重：去掉分隔符，中国大陆号码去掉 +86 / 0086 前缀 */
export function normalizePhone(raw: string): string {
  const c = cleanPhone(raw);
  const m = c.match(/^(?:\+86|0086)(1\d{10})$/);
  return m ? m[1] : c;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function normalizeIdentityValue(kind: Identity['kind'], raw: string): string {
  return kind === 'phone' ? normalizePhone(raw) : normalizeEmail(raw);
}

/** 138 1234 5678 / +86 138 1234 5678 */
export function formatPhone(raw: string): string {
  const n = cleanPhone(raw);
  const m = n.match(/^(\+86)?(1\d{10})$/);
  if (m) {
    const d = m[2];
    return `${m[1] ? '+86 ' : ''}${d.slice(0, 3)} ${d.slice(3, 7)} ${d.slice(7)}`;
  }
  return raw.trim();
}

export function maskPhone(raw: string): string {
  const n = cleanPhone(raw);
  const digits = n.replace('+', '');
  if (digits.length < 7) return '•'.repeat(digits.length);
  const head = n.startsWith('+86') ? '+86 ' : n.startsWith('+') ? '+' : '';
  const body = n.startsWith('+86') ? digits.slice(2) : digits;
  return `${head}${body.slice(0, 3)} •••• ${body.slice(-4)}`;
}

export function maskEmail(raw: string): string {
  const [name, domain] = raw.trim().split('@');
  if (!domain) return maskText(raw);
  const shown = name.length <= 2 ? name.slice(0, 1) : name.slice(0, 2);
  return `${shown}•••@${domain}`;
}

export function maskText(raw: string): string {
  const s = raw.trim();
  if (s.length <= 1) return '•';
  if (s.length <= 3) return s[0] + '••';
  return s[0] + '•••' + s[s.length - 1];
}

export function displayIdentity(identity: Pick<Identity, 'kind' | 'value'>, privacy: boolean): string {
  if (identity.kind === 'phone') return privacy ? maskPhone(identity.value) : formatPhone(identity.value);
  return privacy ? maskEmail(identity.value) : identity.value;
}

const EMAIL_PROVIDERS: [RegExp, string][] = [
  [/^(qq|foxmail)\.com$/, 'QQ 邮箱'],
  [/^(163|126|yeah)\.net$|^163\.com$|^126\.com$/, '网易邮箱'],
  [/^(gmail|googlemail)\.com$/, 'Gmail'],
  [/^(outlook|hotmail|live|msn)\.[a-z.]+$/, 'Outlook'],
  [/^(icloud|me|mac)\.com$/, 'iCloud'],
  [/^(sina|sina\.cn|vip\.sina)\.com$|^sina\.cn$/, '新浪邮箱'],
  [/^139\.com$/, '139 邮箱'],
  [/^189\.cn$/, '189 邮箱'],
  [/^wo\.cn$/, '沃邮箱'],
  [/^aliyun\.com$/, '阿里邮箱'],
  [/^(yahoo|ymail)\.[a-z.]+$/, 'Yahoo'],
  [/^proton(mail)?\.(me|com)$|^pm\.me$/, 'Proton'],
];

export function emailProvider(email: string): string | undefined {
  const domain = email.trim().toLowerCase().split('@')[1];
  if (!domain) return undefined;
  for (const [re, name] of EMAIL_PROVIDERS) if (re.test(domain)) return name;
  return domain;
}

const PHONE_PREFIX: [RegExp, string][] = [
  [/^1(3[4-9]|4[78]|5[0-27-9]|7[28]|8[2-478]|9[578])/, '中国移动'],
  [/^1(3[0-2]|4[56]|5[56]|66|7[156]|8[56]|96)/, '中国联通'],
  [/^1(33|49|53|7[37]|8[019]|9[0139])/, '中国电信'],
  [/^192/, '中国广电'],
  [/^17[01]|^16[257]/, '虚拟运营商'],
];

/** 按号段猜测运营商（携号转网后不准，只作为默认值） */
export function guessCarrier(phone: string): string | undefined {
  const n = normalizePhone(phone);
  if (!/^1\d{10}$/.test(n)) return n.startsWith('+') ? '海外号码' : undefined;
  for (const [re, name] of PHONE_PREFIX) if (re.test(n)) return name;
  return undefined;
}

export function isValidEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.trim());
}

export function isValidPhone(raw: string): boolean {
  return /^\+?\d{5,15}$/.test(cleanPhone(raw));
}

/** 距离某个 YYYY-MM-DD 还有几天（今天为 0，过期为负数） */
export function daysUntil(date: string, now: Date = new Date()): number | undefined {
  const m = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return undefined;
  const target = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86_400_000);
}

/** 根据名字生成稳定的颜色 */
export function colorFromText(text: string): string {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return `hsl(${h % 360} 55% 48%)`;
}

export function initialOf(name: string): string {
  const s = name.trim();
  if (!s) return '?';
  const first = [...s][0];
  return /[a-z]/i.test(first) ? first.toUpperCase() : first;
}

/** 底色较浅时用深色文字（如黄色系品牌色） */
export function isLightColor(color: string): boolean {
  const m = color.match(/^#([0-9a-f]{6})$/i);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.68;
}
