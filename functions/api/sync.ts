interface Env {
  PAAT_DB: D1Database;
  AUTH_TOKEN_HASH?: string;
}

const MAX_HISTORY = 10;

function corsResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-PAAT-Token',
    },
  });
}

async function ensureSchema(db: D1Database): Promise<void> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS sync_blob (
      id INTEGER PRIMARY KEY DEFAULT 1,
      version INTEGER NOT NULL DEFAULT 0,
      blob TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS sync_blob_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      version INTEGER NOT NULL,
      blob TEXT NOT NULL,
      saved_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

async function pruneHistory(db: D1Database): Promise<void> {
  const count = await db.prepare('SELECT COUNT(*) as cnt FROM sync_blob_history').first<{ cnt: number }>();
  if (count && count.cnt > MAX_HISTORY) {
    await db.exec(`DELETE FROM sync_blob_history WHERE id NOT IN (SELECT id FROM sync_blob_history ORDER BY id DESC LIMIT ${MAX_HISTORY})`);
  }
}

async function addHistory(db: D1Database, version: number, blob: string): Promise<void> {
  await db.prepare('INSERT INTO sync_blob_history (version, blob) VALUES (?, ?)').bind(version, blob).run();
  await pruneHistory(db);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, X-PAAT-Token',
        },
      });
    }

    const url = new URL(request.url);
    if (url.pathname !== '/api/sync/blob') {
      return corsResponse({ error: 'Not found' }, 404);
    }

    const expectedToken = (env.AUTH_TOKEN_HASH || '').trim();
    if (expectedToken) {
      const token = (request.headers.get('X-PAAT-Token') || '').trim();
      if (!token || token !== expectedToken) {
        return corsResponse({ error: 'Unauthorized' }, 401);
      }
    }

    await ensureSchema(env.PAAT_DB);

    if (request.method === 'GET') {
      const row = await env.PAAT_DB.prepare(
        'SELECT version, blob, updated_at FROM sync_blob WHERE id = 1'
      ).first<{ version: number; blob: string; updated_at: string }>();

      if (!row) {
        return corsResponse({ error: 'No data yet', version: 0 }, 404);
      }

      return corsResponse({
        version: row.version,
        updated_at: row.updated_at,
        blob: row.blob,
      });
    }

    if (request.method === 'PUT') {
      let body: { baseVersion: number; blob: string };
      try {
        body = await request.json();
      } catch {
        return corsResponse({ error: 'Invalid JSON body' }, 400);
      }
      if (typeof body.baseVersion !== 'number' || !body.blob) {
        return corsResponse({ error: 'Missing baseVersion or blob' }, 400);
      }

      const current = await env.PAAT_DB.prepare(
        'SELECT version FROM sync_blob WHERE id = 1'
      ).first<{ version: number }>();
      const currentVersion = current?.version ?? 0;

      if (body.baseVersion !== currentVersion) {
        return corsResponse({
          error: 'Conflict: remote has been updated since your last sync',
          remoteVersion: currentVersion,
          yourBaseVersion: body.baseVersion,
          message: `远端版本: ${currentVersion}, 你的基准版本: ${body.baseVersion}. 请先拉取最新数据`,
        }, 409);
      }

      const newVersion = currentVersion + 1;

      // Save history before overwriting
      if (current) {
        const oldRow = await env.PAAT_DB.prepare(
          'SELECT version, blob FROM sync_blob WHERE id = 1'
        ).first<{ version: number; blob: string }>();
        if (oldRow) {
          await addHistory(env.PAAT_DB, oldRow.version, oldRow.blob);
        }
      }

      // Upsert the main row
      await env.PAAT_DB.prepare(
        `INSERT INTO sync_blob (id, version, blob, updated_at) VALUES (1, ?, ?, datetime('now'))
         ON CONFLICT(id) DO UPDATE SET version = ?, blob = ?, updated_at = datetime('now')`
      ).bind(newVersion, body.blob, newVersion, body.blob).run();

      return corsResponse({ version: newVersion, ok: true });
    }

    return corsResponse({ error: 'Method not allowed' }, 405);
  },
};
