import { reduce, type BindingInput } from './model/reducer';
import { emptyDatabase, type Database } from './model/types';

/** 演示用的假数据（号码均为虚构） */
export function sampleDatabase(): Database {
  let db = emptyDatabase();
  const add = (id: string, input: Parameters<typeof reduce>[1] & { type: 'identity/add' }) =>
    (db = reduce(db, { ...input, id }));
  add('demo-p1', {
    type: 'identity/add',
    input: {
      kind: 'phone',
      value: '13800138000',
      label: '主力号',
      color: 'ocean',
      status: 'active',
      carrier: '中国移动',
      region: '广东深圳',
      simType: 'physical',
      monthlyFee: 58,
    },
  });
  const renew = new Date(Date.now() + 12 * 86_400_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  add('demo-p2', {
    type: 'identity/add',
    input: {
      kind: 'phone',
      value: '17000170000',
      label: '保号副卡',
      color: 'sunset',
      status: 'active',
      carrier: '虚拟运营商',
      simType: 'esim',
      monthlyFee: 8,
      renewDate: `${renew.getFullYear()}-${pad(renew.getMonth() + 1)}-${pad(renew.getDate())}`,
      note: '每年充值一次保号',
    },
  });
  add('demo-p3', {
    type: 'identity/add',
    input: {
      kind: 'phone',
      value: '18600186000',
      label: '旧号',
      color: 'graphite',
      status: 'inactive',
      carrier: '中国联通',
      note: '准备注销，先把绑定迁走',
    },
  });
  add('demo-e1', {
    type: 'identity/add',
    input: { kind: 'email', value: 'demo.user@qq.com', label: '常用', color: 'violet', status: 'active' },
  });
  add('demo-e2', {
    type: 'identity/add',
    input: { kind: 'email', value: 'demo.work@outlook.com', label: '工作', color: 'teal', status: 'active' },
  });

  const b = (identityId: string, siteId: string, extra: Partial<BindingInput> = {}): BindingInput => ({
    identityId,
    siteId,
    relation: 'login',
    ...extra,
  });
  db = reduce(db, {
    type: 'binding/add',
    inputs: [
      b('demo-p1', 'p:wechat', { twoFA: true }),
      b('demo-p1', 'p:alipay', { twoFA: true }),
      b('demo-p1', 'p:taobao'),
      b('demo-p1', 'p:jd'),
      b('demo-p1', 'p:12306'),
      b('demo-p1', 'p:meituan'),
      b('demo-p1', 'p:cmb', { relation: 'bound', note: '银行预留手机号' }),
      b('demo-p1', 'p:tax', { relation: 'bound' }),
      b('demo-p2', 'p:xiaohongshu'),
      b('demo-p2', 'p:bilibili', { accountName: '追番小号' }),
      b('demo-p2', 'p:douyin'),
      b('demo-p3', 'p:qq'),
      b('demo-p3', 'p:weibo'),
      b('demo-p3', 'p:neteasemusic'),
      b('demo-e1', 'p:qq', { relation: 'recovery' }),
      b('demo-e1', 'p:apple', { twoFA: true }),
      b('demo-e1', 'p:steam', { accountName: 'demo_gamer' }),
      b('demo-e1', 'p:bilibili', { relation: 'bound' }),
      b('demo-e2', 'p:github', { accountName: 'demo-dev', twoFA: true }),
      b('demo-e2', 'p:feishu'),
      b('demo-e2', 'p:claude'),
      b('demo-e2', 'p:notion'),
      b('demo-e2', 'p:microsoft', { twoFA: true }),
    ],
  });
  return db;
}
