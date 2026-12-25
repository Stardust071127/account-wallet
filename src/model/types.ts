// 核心数据模型：身份（邮箱 / 手机号） —— 绑定关系 —— 网站 / App
// 整个数据库是一份 JSON 文档，方便导入导出和整体加密同步。

export type IdentityKind = 'email' | 'phone';
export type IdentityStatus = 'active' | 'inactive' | 'cancelled';
export type SimType = 'physical' | 'esim';

export interface Identity {
  id: string;
  kind: IdentityKind;
  /** 邮箱地址或手机号（原样保存，显示时再格式化） */
  value: string;
  /** 备注名，例如「主力号」「工作邮箱」 */
  label?: string;
  /** 卡片配色 key，见 CARD_COLORS */
  color: string;
  status: IdentityStatus;
  // —— 仅手机号 ——
  carrier?: string;
  region?: string;
  simType?: SimType;
  /** 月租（元） */
  monthlyFee?: number;
  /** 下一次保号 / 续费日期，YYYY-MM-DD */
  renewDate?: string;
  note?: string;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export type Category =
  | 'social'
  | 'shopping'
  | 'finance'
  | 'travel'
  | 'media'
  | 'work'
  | 'cloud'
  | 'ai'
  | 'game'
  | 'gov'
  | 'other';

export interface Site {
  /** 内置网站为 `p:<key>`，自定义网站为随机 id */
  id: string;
  name: string;
  domain?: string;
  category: Category;
  /** 头像底色 */
  color?: string;
  builtin?: boolean;
}

/**
 * login    —— 用这个邮箱/手机号注册、登录
 * bound    —— 作为安全手机 / 安全邮箱绑定（接收验证码）
 * recovery —— 仅用于找回账号
 */
export type Relation = 'login' | 'bound' | 'recovery';

export interface Binding {
  id: string;
  identityId: string;
  siteId: string;
  /** 在该网站上的用户名 / 昵称 / UID */
  accountName?: string;
  relation: Relation;
  /** 是否开启了两步验证 */
  twoFA?: boolean;
  note?: string;
  createdAt: number;
  updatedAt: number;
}

export type Theme = 'system' | 'light' | 'dark';

export interface Settings {
  theme: Theme;
  privacy: boolean;
  /** 提前多少天提醒保号 / 续费 */
  remindDays: number;
}

export interface Database {
  schema: 1;
  identities: Identity[];
  /** 只存自定义网站；内置网站在代码里 */
  sites: Site[];
  bindings: Binding[];
  settings: Settings;
}

export const SCHEMA_VERSION = 1 as const;

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  privacy: false,
  remindDays: 30,
};

export function emptyDatabase(): Database {
  return {
    schema: SCHEMA_VERSION,
    identities: [],
    sites: [],
    bindings: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export const RELATION_LABEL: Record<Relation, string> = {
  login: '注册/登录',
  bound: '安全绑定',
  recovery: '找回用',
};

export const STATUS_LABEL: Record<IdentityStatus, string> = {
  active: '在用',
  inactive: '停用',
  cancelled: '已注销',
};

export const CATEGORY_LABEL: Record<Category, string> = {
  social: '社交',
  shopping: '购物外卖',
  finance: '支付金融',
  travel: '出行旅游',
  media: '影音阅读',
  work: '办公开发',
  cloud: '账号云服务',
  ai: 'AI 工具',
  game: '游戏',
  gov: '政务生活',
  other: '其他',
};

/** 卡片配色：[底色, 印刷深色]。key 保存在数据里，不要改名。 */
export const CARD_COLORS: Record<string, [string, string]> = {
  ocean: ['#2d5b88', '#1c3c5e'],
  violet: ['#5c4b86', '#3b2f5c'],
  sunset: ['#c8622f', '#8f3f19'],
  forest: ['#2f6a4f', '#1c4533'],
  rose: ['#b04457', '#7a2a38'],
  graphite: ['#3b3a38', '#222120'],
  gold: ['#a9843a', '#6f5320'],
  teal: ['#2b7472', '#184d4b'],
};

export const CARD_COLOR_NAMES: Record<string, string> = {
  ocean: '邮政蓝',
  violet: '黛紫',
  sunset: '赭橙',
  forest: '松绿',
  rose: '胭脂',
  graphite: '石墨',
  gold: '琥珀',
  teal: '青瓷',
};

export const CARRIERS = ['中国移动', '中国联通', '中国电信', '中国广电', '虚拟运营商', '海外号码', '其他'];
