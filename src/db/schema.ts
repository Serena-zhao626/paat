// Exact SQL from models.py init_db()
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS account (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    platform TEXT NOT NULL,
    account_type TEXT NOT NULL CHECK(account_type IN ('银行','三方支付','券商')),
    currency TEXT NOT NULL CHECK(currency IN ('CNY','GBP','USD','EUR')),
    region TEXT NOT NULL CHECK(region IN ('境内','境外')),
    balance TEXT NOT NULL DEFAULT '0',
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS holding (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER NOT NULL,
    product_name TEXT NOT NULL,
    holding_type TEXT NOT NULL CHECK(holding_type IN ('定期理财','结构性存款','现金管理')),
    product_id INTEGER,
    principal TEXT NOT NULL,
    currency TEXT NOT NULL CHECK(currency IN ('CNY','GBP','USD','EUR')),
    expected_annual_return TEXT,
    expected_return_min TEXT,
    expected_return_max TEXT,
    start_date TEXT NOT NULL,
    end_date TEXT,
    status TEXT NOT NULL DEFAULT '持有中' CHECK(status IN ('持有中','已到期','提前赎回','已处置')),
    reason TEXT,
    risk_level TEXT CHECK(risk_level IN ('PR1','PR2','PR3')),
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (account_id) REFERENCES account(id)
);

CREATE TABLE IF NOT EXISTS disposition (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    holding_id INTEGER NOT NULL UNIQUE,
    disposition_type TEXT NOT NULL CHECK(disposition_type IN ('续投同款','赎回到活期','换其他产品','部分赎回')),
    is_early_redeem INTEGER NOT NULL DEFAULT 0,
    redeem_amount TEXT,
    actual_amount TEXT NOT NULL,
    actual_annual_return TEXT,
    deviation TEXT,
    followup_holding_id INTEGER,
    notes TEXT,
    disposition_date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (holding_id) REFERENCES holding(id),
    FOREIGN KEY (followup_holding_id) REFERENCES holding(id)
);

CREATE TABLE IF NOT EXISTS product (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    issuer TEXT NOT NULL,
    product_type TEXT NOT NULL CHECK(product_type IN ('定期理财','结构性存款','现金管理','场外公募基金')),
    risk_level TEXT NOT NULL CHECK(risk_level IN ('PR1','PR2','PR3')),
    term_days INTEGER NOT NULL,
    expected_annual_return TEXT,
    expected_return_min TEXT,
    expected_return_max TEXT,
    capital_protected INTEGER NOT NULL DEFAULT 1,
    min_purchase TEXT,
    entry_date TEXT NOT NULL,
    still_available INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS cashflow_event (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL CHECK(event_type IN ('收入','支出')),
    name TEXT NOT NULL,
    amount TEXT NOT NULL,
    currency TEXT NOT NULL CHECK(currency IN ('CNY','GBP','USD','EUR')),
    account_id INTEGER,
    notes TEXT,
    is_recurring INTEGER NOT NULL DEFAULT 0,
    cycle TEXT,
    event_date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (account_id) REFERENCES account(id)
);

CREATE TABLE IF NOT EXISTS exchange_rate (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    currency_pair TEXT NOT NULL UNIQUE CHECK(currency_pair IN ('GBP/CNY','USD/CNY','EUR/CNY')),
    rate TEXT NOT NULL,
    updated_date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS allocation_plan (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS allocation_item (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id INTEGER NOT NULL,
    product_name TEXT NOT NULL,
    platform TEXT NOT NULL,
    invest_amount TEXT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'CNY' CHECK(currency IN ('CNY','GBP','USD','EUR')),
    expected_annual_return TEXT NOT NULL,
    term_days INTEGER NOT NULL,
    product_subtype TEXT NOT NULL DEFAULT '到期自动型' CHECK(product_subtype IN ('现金管理','持有期固收','到期自动型')),
    risk_level TEXT NOT NULL DEFAULT 'PR2' CHECK(risk_level IN ('PR1','PR2','PR3')),
    start_date TEXT,
    end_date TEXT,
    status TEXT NOT NULL DEFAULT '计划中' CHECK(status IN ('计划中','已执行','已到期')),
    converted_holding_id INTEGER,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (plan_id) REFERENCES allocation_plan(id) ON DELETE CASCADE,
    FOREIGN KEY (converted_holding_id) REFERENCES holding(id)
);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
`;
