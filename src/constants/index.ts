export const CURRENCIES = ['CNY', 'GBP', 'USD', 'EUR'] as const;
export const HOLDING_TYPES = ['定期理财', '结构性存款', '现金管理'] as const;
export const DISPOSITION_TYPES = ['续投同款', '赎回到活期', '换其他产品', '部分赎回'] as const;
export const RISK_LEVELS = ['PR1', 'PR2', 'PR3'] as const;
export const ACCOUNT_TYPES = ['银行', '三方支付', '券商'] as const;
export const REGIONS = ['境内', '境外'] as const;
export const PRODUCT_SUBTYPES = ['现金管理', '持有期固收', '到期自动型'] as const;
export type ProductSubtype = typeof PRODUCT_SUBTYPES[number];
export const PROJECTION_PERIODS = [30, 60, 90, 120, 180, 365] as const;

export const STATUS_LABELS: Record<string, string> = {
  '持有中': '🟢',
  '已到期': '🟠',
  '提前赎回': '⚪',
  '已处置': '✅',
};

export const PLATFORMS = [
  '工行', '建行', '农行', '中行', '交行', '招行',
  '浦发', '中信', '兴业', '光大', '民生', '平安', '邮储',
  '微信', '支付宝',
  'HSBC UK', '工行Visa', '苏格兰银行',
  'Barclays', 'Lloyds', 'NatWest', 'HSBC HK', '中银香港',
  '华泰证券', '老虎证券', '富途证券',
];

export const PRODUCT_TYPES = [...HOLDING_TYPES, '场外公募基金'] as const;

export const CURRENCY_PAIRS = [
  { pair: 'GBP/CNY' as const, label: '英镑 → 人民币' },
  { pair: 'USD/CNY' as const, label: '美元 → 人民币' },
  { pair: 'EUR/CNY' as const, label: '欧元 → 人民币' },
];
