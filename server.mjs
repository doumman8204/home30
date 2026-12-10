import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import handler from './dist/server/index.js';

const db = new DatabaseSync(process.env.HANDAL_DATABASE || new URL('./consultations.sqlite', import.meta.url));
db.exec(readFileSync(new URL('./drizzle/0000_consultations.sql', import.meta.url), 'utf8'));
const env = {
  DB: { prepare: sql => ({ bind: (...values) => ({
    run: () => db.prepare(sql).run(...values),
    first: () => db.prepare(sql).get(...values)
  }) }) },
  HANDAL_SHEETS_URL: process.env.HANDAL_SHEETS_URL,
  HANDAL_SHEETS_SECRET: process.env.HANDAL_SHEETS_SECRET
};
const port = Number(process.env.HANDAL_PORT || 4173);
const origin = 'http://127.0.0.1:' + port;
createServer(async (incoming, outgoing) => {
  try {
    const method = incoming.method;
    const body = method === 'GET' || method === 'HEAD' ? undefined : incoming;
    const request = new Request(origin + incoming.url, { method, headers: incoming.headers, body, duplex: 'half' });
    const response = await handler.fetch(request, env);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    outgoing.writeHead(500).end();
  }
}).listen(port, '127.0.0.1', () => console.log('Local: ' + origin));
