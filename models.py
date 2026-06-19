import sqlite3
import os
from datetime import date

DB_DIR = os.path.join(os.path.dirname(__file__), "data")
DB_PATH = os.path.join(DB_DIR, "paat.db")


def get_db() -> sqlite3.Connection:
    os.makedirs(DB_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    conn = get_db()
    conn.executescript("""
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
    """)
    # Migration: add columns that may not exist in older databases
    for col, defn in [("account_id", "INTEGER REFERENCES account(id)"), ("notes", "TEXT")]:
        try:
            conn.execute(f"ALTER TABLE cashflow_event ADD COLUMN {col} {defn}")
        except sqlite3.OperationalError:
            pass
    conn.commit()
    conn.close()


# ── Account CRUD ──

def get_all_accounts():
    conn = get_db()
    rows = conn.execute("SELECT * FROM account ORDER BY id").fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_account(account_id):
    conn = get_db()
    row = conn.execute("SELECT * FROM account WHERE id = ?", (account_id,)).fetchone()
    conn.close()
    return dict(row) if row else None


def insert_account(name, platform, account_type, currency, region, balance):
    conn = get_db()
    conn.execute(
        "INSERT INTO account (name, platform, account_type, currency, region, balance) VALUES (?, ?, ?, ?, ?, ?)",
        (name, platform, account_type, currency, region, balance),
    )
    conn.commit()
    conn.close()


def update_account(account_id, name, platform, account_type, currency, region, balance):
    conn = get_db()
    conn.execute(
        "UPDATE account SET name=?, platform=?, account_type=?, currency=?, region=?, balance=?, updated_at=datetime('now','localtime') WHERE id=?",
        (name, platform, account_type, currency, region, balance, account_id),
    )
    conn.commit()
    conn.close()


def delete_account(account_id):
    conn = get_db()
    conn.execute("DELETE FROM account WHERE id = ?", (account_id,))
    conn.commit()
    conn.close()


def count_holdings_for_account(account_id):
    conn = get_db()
    row = conn.execute("SELECT COUNT(*) AS n FROM holding WHERE account_id = ?", (account_id,)).fetchone()
    conn.close()
    return row["n"]


# ── Holding CRUD ──

def auto_expire_holdings():
    """启动时自动将到期日 ≤ 今天的'持有中'持仓变为'已到期'"""
    conn = get_db()
    today = __import__("datetime").date.today().isoformat()
    conn.execute(
        "UPDATE holding SET status='已到期', updated_at=datetime('now','localtime') "
        "WHERE status='持有中' AND end_date IS NOT NULL AND end_date <= ?",
        (today,),
    )
    conn.commit()
    conn.close()


def get_all_holdings():
    conn = get_db()
    rows = conn.execute(
        "SELECT h.*, a.name AS account_name, a.platform AS account_platform FROM holding h JOIN account a ON h.account_id = a.id ORDER BY h.id"
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_holding(holding_id):
    conn = get_db()
    row = conn.execute("SELECT * FROM holding WHERE id = ?", (holding_id,)).fetchone()
    conn.close()
    return dict(row) if row else None


def insert_holding(account_id, product_name, holding_type, principal, currency,
                   expected_annual_return, expected_return_min, expected_return_max,
                   start_date, end_date, reason, risk_level, product_id=None):
    conn = get_db()
    conn.execute(
        "INSERT INTO holding (account_id, product_name, holding_type, product_id, principal, "
        "currency, expected_annual_return, expected_return_min, expected_return_max, "
        "start_date, end_date, reason, risk_level) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (account_id, product_name, holding_type, product_id, principal, currency,
         expected_annual_return, expected_return_min, expected_return_max,
         start_date, end_date, reason, risk_level),
    )
    conn.commit()
    conn.close()


def update_holding(holding_id, account_id, product_name, holding_type, principal, currency,
                   expected_annual_return, expected_return_min, expected_return_max,
                   start_date, end_date, reason, risk_level):
    conn = get_db()
    conn.execute(
        "UPDATE holding SET account_id=?, product_name=?, holding_type=?, principal=?, "
        "currency=?, expected_annual_return=?, expected_return_min=?, expected_return_max=?, "
        "start_date=?, end_date=?, reason=?, risk_level=?, "
        "updated_at=datetime('now','localtime') WHERE id=?",
        (account_id, product_name, holding_type, principal, currency,
         expected_annual_return, expected_return_min, expected_return_max,
         start_date, end_date, reason, risk_level, holding_id),
    )
    conn.commit()
    conn.close()


def delete_holding(holding_id):
    conn = get_db()
    conn.execute("DELETE FROM holding WHERE id = ?", (holding_id,))
    conn.commit()
    conn.close()


def count_dispositions_for_holding(holding_id):
    conn = get_db()
    row = conn.execute("SELECT COUNT(*) AS n FROM disposition WHERE holding_id = ?", (holding_id,)).fetchone()
    conn.close()
    return row["n"]


def delete_holding_with_dispositions(holding_id):
    conn = get_db()
    conn.execute("DELETE FROM disposition WHERE holding_id = ?", (holding_id,))
    conn.execute("DELETE FROM holding WHERE id = ?", (holding_id,))
    conn.commit()
    conn.close()


# ── Exchange Rates ──

def get_exchange_rates():
    conn = get_db()
    rows = conn.execute("SELECT * FROM exchange_rate ORDER BY currency_pair").fetchall()
    conn.close()
    return [dict(r) for r in rows]


def upsert_exchange_rate(currency_pair, rate):
    conn = get_db()
    today = __import__("datetime").date.today().isoformat()
    conn.execute(
        "INSERT INTO exchange_rate (currency_pair, rate, updated_date) VALUES (?, ?, ?) "
        "ON CONFLICT(currency_pair) DO UPDATE SET rate=excluded.rate, updated_date=excluded.updated_date",
        (currency_pair, rate, today),
    )
    conn.commit()
    conn.close()


# ── Settings (key-value) ──

def _ensure_settings_table():
    conn = get_db()
    conn.execute("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
    conn.commit()
    conn.close()


def get_setting(key, default=None):
    _ensure_settings_table()
    conn = get_db()
    row = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
    conn.close()
    return row["value"] if row else default


def set_setting(key, value):
    _ensure_settings_table()
    conn = get_db()
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        (key, value),
    )
    conn.commit()
    conn.close()


# ── Product CRUD ──

def get_all_products():
    conn = get_db()
    rows = conn.execute("SELECT * FROM product ORDER BY entry_date DESC, id DESC").fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_product(product_id):
    conn = get_db()
    row = conn.execute("SELECT * FROM product WHERE id = ?", (product_id,)).fetchone()
    conn.close()
    return dict(row) if row else None


def insert_product(name, issuer, product_type, risk_level, term_days,
                   expected_annual_return, expected_return_min, expected_return_max,
                   capital_protected, min_purchase, entry_date, still_available):
    conn = get_db()
    conn.execute(
        "INSERT INTO product (name, issuer, product_type, risk_level, term_days, "
        "expected_annual_return, expected_return_min, expected_return_max, "
        "capital_protected, min_purchase, entry_date, still_available) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (name, issuer, product_type, risk_level, term_days,
         expected_annual_return, expected_return_min, expected_return_max,
         capital_protected, min_purchase, entry_date, still_available),
    )
    conn.commit()
    conn.close()


def update_product(product_id, name, issuer, product_type, risk_level, term_days,
                   expected_annual_return, expected_return_min, expected_return_max,
                   capital_protected, min_purchase, entry_date, still_available):
    conn = get_db()
    conn.execute(
        "UPDATE product SET name=?, issuer=?, product_type=?, risk_level=?, term_days=?, "
        "expected_annual_return=?, expected_return_min=?, expected_return_max=?, "
        "capital_protected=?, min_purchase=?, entry_date=?, still_available=? WHERE id=?",
        (name, issuer, product_type, risk_level, term_days,
         expected_annual_return, expected_return_min, expected_return_max,
         capital_protected, min_purchase, entry_date, still_available, product_id),
    )
    conn.commit()
    conn.close()


def delete_product(product_id):
    conn = get_db()
    conn.execute("DELETE FROM product WHERE id = ?", (product_id,))
    conn.commit()
    conn.close()


# ── Cashflow CRUD ──

def _adjust_balance(conn, account_id, amount_str, is_add):
    if not account_id:
        return
    from decimal import Decimal
    cur = conn.execute("SELECT balance FROM account WHERE id = ?", (account_id,)).fetchone()
    if cur:
        new_bal = Decimal(cur["balance"]) + Decimal(amount_str) if is_add else Decimal(cur["balance"]) - Decimal(amount_str)
        conn.execute("UPDATE account SET balance=?, updated_at=datetime('now','localtime') WHERE id=?", (str(new_bal), account_id))


def get_all_cashflow_events():
    conn = get_db()
    rows = conn.execute(
        "SELECT c.*, a.name AS account_name FROM cashflow_event c LEFT JOIN account a ON c.account_id = a.id ORDER BY c.event_date DESC, c.id DESC"
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_cashflow_event(event_id):
    conn = get_db()
    row = conn.execute("SELECT * FROM cashflow_event WHERE id = ?", (event_id,)).fetchone()
    conn.close()
    return dict(row) if row else None


def insert_cashflow_event(event_type, name, amount, currency, account_id, notes, is_recurring, cycle, event_date):
    conn = get_db()
    conn.execute(
        "INSERT INTO cashflow_event (event_type, name, amount, currency, account_id, notes, is_recurring, cycle, event_date) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (event_type, name, amount, currency, account_id, notes, is_recurring, cycle, event_date),
    )
    _adjust_balance(conn, account_id, amount, event_type == "收入")
    conn.commit()
    conn.close()


def update_cashflow_event(event_id, event_type, name, amount, currency, account_id, notes, is_recurring, cycle, event_date):
    conn = get_db()
    old = conn.execute("SELECT * FROM cashflow_event WHERE id = ?", (event_id,)).fetchone()
    if old:
        _adjust_balance(conn, old["account_id"], old["amount"], old["event_type"] != "收入")
        _adjust_balance(conn, account_id, amount, event_type == "收入")
    conn.execute(
        "UPDATE cashflow_event SET event_type=?, name=?, amount=?, currency=?, account_id=?, "
        "notes=?, is_recurring=?, cycle=?, event_date=? WHERE id=?",
        (event_type, name, amount, currency, account_id, notes, is_recurring, cycle, event_date, event_id),
    )
    conn.commit()
    conn.close()


def delete_cashflow_event(event_id):
    conn = get_db()
    old = conn.execute("SELECT * FROM cashflow_event WHERE id = ?", (event_id,)).fetchone()
    if old:
        _adjust_balance(conn, old["account_id"], old["amount"], old["event_type"] != "收入")
    conn.execute("DELETE FROM cashflow_event WHERE id = ?", (event_id,))
    conn.commit()
    conn.close()


# ── Export / Import ──

def export_all_data():
    conn = get_db()
    data = {}
    for table in ["account", "holding", "disposition", "product", "cashflow_event", "exchange_rate", "settings"]:
        rows = conn.execute(f"SELECT * FROM {table}").fetchall()
        data[table] = [dict(r) for r in rows]
    conn.close()
    return data


def import_all_data(data):
    conn = get_db()
    conn.execute("PRAGMA foreign_keys = OFF")
    for table in ["account", "holding", "disposition", "product", "cashflow_event", "exchange_rate", "settings"]:
        conn.execute(f"DELETE FROM {table}")
    for table in ["account", "holding", "disposition", "product", "cashflow_event", "exchange_rate", "settings"]:
        rows = data.get(table, [])
        if rows:
            columns = list(rows[0].keys())
            placeholders = ", ".join(["?" for _ in columns])
            col_names = ", ".join(columns)
            for row in rows:
                values = [row[c] for c in columns]
                conn.execute(f"INSERT INTO {table} ({col_names}) VALUES ({placeholders})", values)
    conn.execute("PRAGMA foreign_keys = ON")
    conn.commit()
    conn.close()


# ── Dashboard data ──

def get_dashboard_data():
    from decimal import Decimal
    from datetime import date as dt_date, timedelta

    today = dt_date.today()
    today_str = today.isoformat()
    seven_days_str = (today + timedelta(days=7)).isoformat()

    rates = get_exchange_rates()
    rate_map = {r["currency_pair"]: Decimal(r["rate"]) for r in rates}
    accounts = get_all_accounts()
    holdings = get_all_holdings()
    waterline_str = get_setting("waterline", "10000")
    waterline = Decimal(waterline_str)

    def to_cny(amount_str, currency):
        if not amount_str:
            return Decimal("0")
        amount = Decimal(amount_str)
        if currency == "CNY":
            return amount
        pair = f"{currency}/CNY"
        rate = rate_map.get(pair)
        return amount * rate if rate else Decimal("0")

    # missing rates
    used_currencies = set()
    for a in accounts:
        if a["currency"] != "CNY":
            used_currencies.add(a["currency"])
    for h in holdings:
        if h["currency"] != "CNY":
            used_currencies.add(h["currency"])
    missing_rates = [f"{c}/CNY" for c in used_currencies if f"{c}/CNY" not in rate_map]

    # totals
    total_balance_cny = sum((to_cny(a["balance"], a["currency"]) for a in accounts), Decimal("0"))
    total_holding_cny = sum((to_cny(h["principal"], h["currency"]) for h in holdings), Decimal("0"))
    total_cny = total_balance_cny + total_holding_cny

    # free vs locked
    free_cash_cny = sum((to_cny(h["principal"], h["currency"]) for h in holdings if h["holding_type"] == "现金管理"), Decimal("0"))
    free_cny = total_balance_cny + free_cash_cny
    locked_cny = total_cny - free_cny
    exceed_waterline = free_cny - waterline if free_cny > waterline else Decimal("0")

    # by platform: account balance + its holdings, in CNY
    acc_platform = {a["id"]: a["platform"] for a in accounts}
    platform_cny = {}
    for a in accounts:
        amt = to_cny(a["balance"], a["currency"])
        platform_cny[a["platform"]] = platform_cny.get(a["platform"], Decimal("0")) + amt
    for h in holdings:
        platform = acc_platform.get(h["account_id"], "")
        amt = to_cny(h["principal"], h["currency"])
        platform_cny[platform] = platform_cny.get(platform, Decimal("0")) + amt
    by_platform = sorted(
        [{"platform": k, "amount_cny": v} for k, v in platform_cny.items()],
        key=lambda x: x["amount_cny"], reverse=True,
    )

    # by currency: sum in original currency
    currency_orig = {}
    for a in accounts:
        cur = a["currency"]
        amt = Decimal(a["balance"])
        currency_orig[cur] = currency_orig.get(cur, Decimal("0")) + amt
    for h in holdings:
        cur = h["currency"]
        amt = Decimal(h["principal"])
        currency_orig[cur] = currency_orig.get(cur, Decimal("0")) + amt
    by_currency = sorted(
        [{"currency": k, "amount_orig": v, "amount_cny": to_cny(str(v), k)} for k, v in currency_orig.items()],
        key=lambda x: x["amount_cny"], reverse=True,
    )

    # upcoming & overdue
    upcoming = [h for h in holdings if h["end_date"] and today_str <= h["end_date"] <= seven_days_str and h["status"] == "持有中"]
    upcoming_count = len(upcoming)
    upcoming_total_cny = sum((to_cny(h["principal"], h["currency"]) for h in upcoming), Decimal("0"))
    overdue = [h for h in holdings if h["end_date"] and h["end_date"] < today_str and h["status"] == "已到期"]
    overdue_count = len(overdue)

    return {
        "total_cny": total_cny,
        "free_cny": free_cny,
        "locked_cny": locked_cny,
        "total_balance_cny": total_balance_cny,
        "total_holding_cny": total_holding_cny,
        "by_platform": by_platform,
        "by_currency": by_currency,
        "upcoming_count": upcoming_count,
        "upcoming_total_cny": upcoming_total_cny,
        "overdue_count": overdue_count,
        "waterline": waterline,
        "exceed_waterline": exceed_waterline,
        "missing_rates": missing_rates,
    }
