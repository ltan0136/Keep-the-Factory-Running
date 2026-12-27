'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startRoom } = require('../tools/room');
const N = require('../src/network');

async function connect(t, options) {
  const { links, close } = await startRoom(options);
  t.after(close);
  const base = new URL(links.buyer).origin;
  function request(role, revision, action) {
    const read = action === undefined;
    return fetch(base + '/order', {
      method: read ? 'GET' : 'POST',
      headers: {
        Origin: base,
        Authorization: 'Bearer ' + new URL(links[role]).hash.slice(1),
        'content-type': 'application/json',
      },
      body: read ? undefined : JSON.stringify({ revision, action }),
    });
  }
  return { base, links, request };
}

test('local room issues separate seats and never embeds links in exported orders', async (t) => {
  const { base, links, request } = await connect(t, { groups: 8 });
  assert.equal(new Set(Object.values(links)).size, 27);
  assert.equal(new URL(base).hostname, '127.0.0.1');
  assert.equal((await fetch(base + '/order')).status, 403);
  const first = await request('B8');
  const data = await first.json();
  assert.equal(data.role, 'B8');
  assert.equal(data.packet.events.length, 0);
  const html = await (await fetch(base)).text();
  assert.ok(html.includes('<body data-room>'));
  for (const url of Object.values(links)) {
    const token = new URL(url).hash;
    assert.equal(html.includes(token.slice(1)), false);
    assert.equal(JSON.stringify(data).includes(token.slice(1)), false);
  }
  assert.equal((await request('buyer', 0, { kind: 'offer', capacity: 10, price: 10 })).status, 400);
  assert.equal(
    (await request('buyer', 0, { kind: 'offer', actor: 'B', capacity: 10, price: 10 })).status,
    400,
  );
  assert.equal((await request('quality', 0, { kind: 'amend', due: 5, budget: 2000 })).status, 400);
  assert.equal((await request('dispatch', 0, { kind: 'receive' })).status, 400);
  assert.equal((await (await request('dispatch')).json()).packet.events.length, 0);
});

test('concurrent decisions cannot sign a revised order or advance production twice', async (t) => {
  const { request } = await connect(t);
  const bid = (capacity, price) => ({ kind: 'offer', capacity, price });
  const sent = await Promise.all([request('A', 0, bid(14, 18)), request('B', 0, bid(10, 22))]);
  assert.deepEqual(sent.map((x) => x.status).sort(), [200, 409]);
  const conflict = await sent.find((x) => x.status === 409).json();
  const retry = conflict.role;
  assert.equal(conflict.packet.events.length, 1);
  assert.equal((await request(retry, 1, retry === 'A' ? bid(14, 18) : bid(10, 22))).status, 200);
  assert.equal((await request('C', 2, bid(6, 31))).status, 200);
  const sign = { kind: 'sign' };
  assert.equal((await request('buyer', 3, sign)).status, 200);
  assert.equal((await request('C', 4, bid(6, 30))).status, 200);
  assert.equal((await request('A', 4, sign)).status, 409);
  let revision = 5;
  for (const actor of ['A', 'B', 'C', 'buyer'])
    assert.equal((await request(actor, revision++, sign)).status, 200);
  const step = { kind: 'step' };
  assert.equal((await request('B', revision, step)).status, 400);
  assert.equal((await request('dispatch', revision, step)).status, 200);
  assert.equal((await request('dispatch', revision, step)).status, 409);
  const saved = await (await request('quality')).json();
  const s = N.replay(saved.packet);
  assert.equal(s.at, 1);
  assert.equal(s.spent, 252);
});
