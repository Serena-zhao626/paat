export interface Account {
  id: number;
  name: string;
  platform: string;
  account_type: '银行' | '三方支付' | '券商';
  currency: 'CNY' | 'GBP' | 'USD' | 'EUR';
  region: '境内' | '境外';
  balance: string;
  created_at: string;
  updated_at: string;
}

export interface Holding {
  id: number;
  account_id: number;
  product_name: string;
  holding_type: '定期理财' | '结构性存款' | '现金管理';
  product_id: number | null;
  principal: string;
  currency: 'CNY' | 'GBP' | 'USD' | 'EUR';
  expected_annual_return: string | null;
  expected_return_min: string | null;
  expected_return_max: string | null;
  start_date: string;
  end_date: string | null;
  status: '持有中' | '已到期' | '提前赎回' | '已处置';
  reason: string | null;
  risk_level: 'PR1' | 'PR2' | 'PR3' | null;
  created_at: string;
  updated_at: string;
  /* joined fields */
  account_name?: string;
  account_platform?: string;
}

export interface DispositionJoined {
  id: number;
  holding_id: number;
  disposition_type: '续投同款' | '赎回到活期' | '换其他产品' | '部分赎回';
  is_early_redeem: number;
  redeem_amount: string | null;
  actual_amount: string;
  actual_annual_return: string | null;
  deviation: string | null;
  followup_holding_id: number | null;
  notes: string | null;
  disposition_date: string;
  created_at: string;
  /* joined */
  product_name: string;
  holding_type: string;
  principal: string;
  currency: string;
  expected_annual_return: string | null;
  start_date: string;
  end_date: string | null;
  expected_return_min: string | null;
  expected_return_max: string | null;
  account_name: string;
  platform: string;
}

export interface Disposition {
  id: number;
  holding_id: number;
  disposition_type: string;
  is_early_redeem: number;
  redeem_amount: string | null;
  actual_amount: string;
  actual_annual_return: string | null;
  deviation: string | null;
  followup_holding_id: number | null;
  notes: string | null;
  disposition_date: string;
  created_at: string;
  /* minimal joined */
  product_name?: string;
  holding_type?: string;
  principal?: string;
  currency?: string;
  start_date?: string;
}

export interface Product {
  id: number;
  name: string;
  issuer: string;
  product_type: '定期理财' | '结构性存款' | '现金管理' | '场外公募基金';
  risk_level: 'PR1' | 'PR2' | 'PR3';
  term_days: number;
  expected_annual_return: string | null;
  expected_return_min: string | null;
  expected_return_max: string | null;
  capital_protected: number;
  min_purchase: string | null;
  entry_date: string;
  still_available: number;
  created_at: string;
}

export interface CashflowEvent {
  id: number;
  event_type: '收入' | '支出';
  name: string;
  amount: string;
  currency: 'CNY' | 'GBP' | 'USD' | 'EUR';
  account_id: number | null;
  notes: string | null;
  is_recurring: number;
  cycle: string | null;
  event_date: string;
  created_at: string;
  /* joined */
  account_name?: string;
}

export interface ExchangeRate {
  id: number;
  currency_pair: 'GBP/CNY' | 'USD/CNY' | 'EUR/CNY';
  rate: string;
  updated_date: string;
}

export interface Setting {
  key: string;
  value: string;
}

export interface DashboardData {
  totalCny: string;
  freeCny: string;
  lockedCny: string;
  totalBalanceCny: string;
  totalHoldingCny: string;
  byPlatform: { platform: string; amountCny: string }[];
  byCurrency: { currency: string; amountOrig: string; amountCny: string }[];
  upcomingCount: number;
  upcomingTotalCny: string;
  overdueCount: number;
  waterline: string;
  exceedWaterline: string;
  missingRates: string[];
}

export interface TimelineEntry {
  日期: string;
  类型: string;
  描述: string;
  金额: string;
  币种: string;
  账户: string;
  详情: string;
  _source: 'disp' | 'cf';
  _id: number;
}

export interface CalcReturnResult {
  actualAnnual: number | null;
  deviation: number | null;
  zone: 'below' | 'within' | 'above' | null;
}

export interface AllocationPlan {
  id: number;
  name: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  /* computed */
  totalInvestCny?: string;
  totalExpectedReturn?: string;
  itemCount?: number;
}

export interface AllocationItem {
  id: number;
  plan_id: number;
  product_name: string;
  platform: string;
  invest_amount: string;
  currency: 'CNY' | 'GBP' | 'USD' | 'EUR';
  expected_annual_return: string;
  term_days: number;
  product_subtype: '现金管理' | '持有期固收' | '到期自动型';
  risk_level: 'PR1' | 'PR2' | 'PR3';
  start_date: string | null;
  end_date: string | null;
  status: '计划中' | '已执行' | '已到期';
  converted_holding_id: number | null;
  notes: string | null;
  created_at: string;
  /* computed */
  estimated_return?: string;
  plan_name?: string;
}

export type CurrencyView = 'cny' | 'orig';
export type ManageSubPage = '资产' | '日历' | '记录' | '产品目录' | '设置';
