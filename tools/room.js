/* Only for a local exercise. Seat links expire when the process stops. */
'use strict';
const { createServer } = require('node:http');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { parseArgs } = require('node:util');
const N = require('../src/network');
const page = require('./build').replace('<body>', '<body data-room>');
async function startRoom(options = {}) {
  let state = N.create({
    product: 'M',
    qty: 36,
    due: 4,
    budget: 1700,
    groups: 1,
    ...options,
    id: 'ROOM-' + randomBytes(5).toString('hex'),
  });
  const seats = new Map(
    ['buyer', 'quality', 'dispatch', ...N.members(state.order)].map((role) => [
      randomBytes(24).toString('hex'),
      role,
    ]),
  );
  const server = createServer(async (req, res) => {
    const host = '127.0.0.1:' + server.address().port;
    function send(status, body = '', type = 'application/json') {
      res.writeHead(status, {
        'Content-Type': type + '; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(body);
    }
    if (req.headers.host !== host) return send(403);
    if (req.method === 'GET' && req.url === '/') return send(200, page, 'text/html');
    if (req.url !== '/order') return send(404);
    const key = /^Bearer ([0-9a-f]{48})$/.exec(req.headers.authorization || '')?.[1];
    const role = seats.get(key);
    if (!role) return send(403);
    const reply = (status = 200) => send(status, JSON.stringify({ role, packet: N.packet(state) }));
    if (req.method === 'GET') {
      if (req.headers['if-none-match'] === `"${state.events.length}"`) return send(304);
      return reply();
    }
    if (req.method !== 'POST') return send(405);
    if (
      req.headers.origin !== 'http://' + host ||
      req.headers['content-type'] !== 'application/json'
    )
      return send(403);
    try {
      if (
        !/^[1-9][0-9]{0,3}$/.test(req.headers['content-length'] || '') ||
        +req.headers['content-length'] > 2048
      )
        return send(413);
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const { revision, action } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (revision !== state.events.length) return reply(409);
      if (!action || Object.hasOwn(action, 'actor')) return send(400);
      state = N.apply(state, { ...action, actor: role });
      return reply();
    } catch {
      return send(400);
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const links = Object.fromEntries([...seats].map(([token, role]) => [role, base + '/#' + token]));
  return { links, close: () => new Promise((resolve) => server.close(resolve)) };
}
module.exports = { startRoom };
if (require.main === module) {
  const { values } = parseArgs({
    options: {
      groups: { type: 'string', default: '1' },
      qty: { type: 'string', default: '36' },
      product: { type: 'string', default: 'M' },
      budget: { type: 'string', default: '1700' },
      due: { type: 'string', default: '4' },
    },
  });
  startRoom({
    ...values,
    groups: +values.groups,
    qty: +values.qty,
    budget: +values.budget,
    due: +values.due,
  })
    .then(({ links }) => {
      console.log(
        '本机协作演练 · 仅供同一台电脑上的可信参与者。每个链接代表一个席位。结束前请导出。',
      );
      for (const [seat, url] of Object.entries(links)) console.log(seat + '   ' + url);
    })
    .catch((err) => {
      console.error(err.message);
      process.exitCode = 1;
    });
}
