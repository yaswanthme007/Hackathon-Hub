import { createServer, type Server } from 'node:http';
import pg from 'pg';

// Minimal local stand-in for Neon's SQL-over-HTTP endpoint, so the same neon-http driver code
// runs against a Postgres on this machine. Test/dev only: it binds to loopback and trusts callers.
export const PROXY_PORT = 55434;
export const PG_BASE = process.env.LOCAL_PG_URL ?? 'postgresql://postgres:dev@127.0.0.1:55433';

type Query = { query: string; params?: unknown[] };
const rawText = { getTypeParser: () => (v: string) => v };

async function run(client: pg.ClientBase, q: Query) {
  const r = await client.query({ text: q.query, values: q.params ?? [], rowMode: 'array', types: rawText as never });
  return {
    command: r.command,
    rowCount: r.rowCount,
    rowAsArray: true,
    fields: (r.fields ?? []).map((f) => ({ name: f.name, dataTypeID: f.dataTypeID })),
    rows: r.rows ?? [],
  };
}

export function startProxy(port = PROXY_PORT): Promise<Server> {
  const pools = new Map<string, pg.Pool>();
  const poolFor = (cs: string) => {
    const name = new URL(cs).pathname.slice(1);
    let p = pools.get(name);
    if (!p) pools.set(name, (p = new pg.Pool({ connectionString: `${PG_BASE}/${name}`, max: 10 })));
    p.on('error', () => {});
    return p;
  };
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const c of req) body += c;
    const send = (code: number, v: unknown) => {
      res.writeHead(code, { 'content-type': 'application/json' });
      res.end(JSON.stringify(v));
    };
    let client: pg.PoolClient | undefined;
    try {
      const parsed = JSON.parse(body) as Query | { queries: Query[] };
      client = await poolFor(String(req.headers['neon-connection-string'])).connect();
      if ('queries' in parsed) {
        await client.query('begin');
        const results = [];
        for (const q of parsed.queries) results.push(await run(client, q));
        await client.query('commit');
        send(200, { results });
      } else send(200, await run(client, parsed));
    } catch (e) {
      await client?.query('rollback').catch(() => {});
      const { message, code, severity, detail, constraint, table, where } = e as pg.DatabaseError;
      send(400, { message, code, severity, detail, constraint, table, where });
    } finally {
      client?.release();
    }
  });
  server.on('close', () => void Promise.all([...pools.values()].map((p) => p.end())));
  return new Promise((ok, fail) => server.once('error', fail).listen(port, '127.0.0.1', () => ok(server)));
}
