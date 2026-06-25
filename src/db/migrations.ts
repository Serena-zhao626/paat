import type { Database } from 'sql.js';

export function migrate(db: Database): void {
  // Ensure settings table exists
  db.run('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)');

  // Check current schema version
  let currentVersion = 0;
  try {
    const rows = db.exec("SELECT value FROM settings WHERE key = 'schema_version'");
    if (rows.length && rows[0].values.length) {
      currentVersion = parseInt(rows[0].values[0]![0] as string, 10);
    }
  } catch {
    // first run, no settings table yet
  }

  if (currentVersion < 1) {
    try {
      db.run('ALTER TABLE cashflow_event ADD COLUMN account_id INTEGER REFERENCES account(id)');
    } catch { /* column already exists */ }
    try {
      db.run('ALTER TABLE cashflow_event ADD COLUMN notes TEXT');
    } catch { /* column already exists */ }
  }

  if (currentVersion < 2) {
    db.run(`CREATE TABLE IF NOT EXISTS allocation_plan (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS allocation_item (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      platform TEXT NOT NULL,
      invest_amount TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'CNY',
      expected_annual_return TEXT NOT NULL,
      term_days INTEGER NOT NULL,
      risk_level TEXT NOT NULL DEFAULT 'PR2',
      start_date TEXT,
      end_date TEXT,
      status TEXT NOT NULL DEFAULT '计划中',
      converted_holding_id INTEGER,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (plan_id) REFERENCES allocation_plan(id) ON DELETE CASCADE,
      FOREIGN KEY (converted_holding_id) REFERENCES holding(id)
    )`);
  }

  if (currentVersion < 3) {
    try {
      db.run("ALTER TABLE allocation_item ADD COLUMN product_subtype TEXT NOT NULL DEFAULT '到期自动型' CHECK(product_subtype IN ('现金管理','持有期固收','到期自动型'))");
    } catch { /* column already exists */ }
  }

  db.run(
    "INSERT INTO settings (key, value) VALUES ('schema_version', '3') ON CONFLICT(key) DO UPDATE SET value = '3'"
  );
}
