import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';
import { createOpenAITranslator, TranslatorUnavailableError } from '../src/translator.js';

const FRAME = 'A'.repeat(200);

async function start(translator = async () => ({ text: 'hello', confidence: 0.9 })) {
  const app = createApp({ db: openDb(), translator, jwtSecret: 'x'.repeat(32) });
  const server = await new Promise((r) => {
    const s = app.listen(0, () => r(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (path, { method = 'GET', body, token } = {}) =>
    fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    });
  return { call, close: () => server.close() };
}

test('register, login, translate, then delete account', async (t) => {
  const { call, close } = await start();
  t.after(close);
  const creds = { email: 'Sam@Example.com', password: 'correct horse' };

  const reg = await call('/api/auth/register', { method: 'POST', body: creds });
  assert.equal(reg.status, 201);
  const { token, user } = await reg.json();
  assert.equal(user.email, 'sam@example.com');

  assert.equal((await call('/api/auth/register', { method: 'POST', body: creds })).status, 409);
  assert.equal((await call('/api/auth/login', { method: 'POST', body: { ...creds, password: 'wrong password' } })).status, 401);
  assert.equal((await call('/api/auth/login', { method: 'POST', body: creds })).status, 200);

  const tr = await call('/api/translate', { method: 'POST', token, body: { frames: [FRAME] } });
  assert.deepEqual(await tr.json(), { text: 'hello', confidence: 0.9 });

  assert.equal((await call('/api/account', { method: 'DELETE', token })).status, 204);
  // token is now useless and the credentials no longer work
  assert.equal((await call('/api/translate', { method: 'POST', token, body: { frames: [FRAME] } })).status, 401);
  assert.equal((await call('/api/auth/login', { method: 'POST', body: creds })).status, 401);
  // the email can be registered again
  assert.equal((await call('/api/auth/register', { method: 'POST', body: creds })).status, 201);
});

test('translate requires auth and validates input', async (t) => {
  const { call, close } = await start();
  t.after(close);
  assert.equal((await call('/api/translate', { method: 'POST', body: { frames: [FRAME] } })).status, 401);

  const { token } = await (await call('/api/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'password1' } })).json();
  assert.equal((await call('/api/translate', { method: 'POST', token, body: { frames: [] } })).status, 400);
  assert.equal((await call('/api/translate', { method: 'POST', token, body: { frames: Array(7).fill(FRAME) } })).status, 400);
});

test('translate maps unconfigured and failing backends to 503 / 502', async (t) => {
  let err = new TranslatorUnavailableError('no key');
  const { call, close } = await start(async () => {
    throw err;
  });
  t.after(close);
  const { token } = await (await call('/api/auth/register', { method: 'POST', body: { email: 'a@b.co', password: 'password1' } })).json();
  assert.equal((await call('/api/translate', { method: 'POST', token, body: { frames: [FRAME] } })).status, 503);
  err = new Error('boom');
  assert.equal((await call('/api/translate', { method: 'POST', token, body: { frames: [FRAME] } })).status, 502);
});

test('OpenAI translator builds a vision request and parses the reply', async () => {
  let sent;
  const translate = createOpenAITranslator({
    apiKey: 'k',
    fetchImpl: async (url, init) => {
      sent = { url, init, body: JSON.parse(init.body) };
      return { ok: true, json: async () => ({ choices: [{ message: { content: '{"text":" thank you ","confidence":2}' } }] }) };
    },
  });
  const out = await translate({ frames: [FRAME, FRAME], previous: 'hi' });
  assert.deepEqual(out, { text: 'thank you', confidence: 1 });
  assert.equal(sent.init.headers.Authorization, 'Bearer k');
  assert.equal(sent.body.messages[1].content.filter((c) => c.type === 'image_url').length, 2);

  const noKey = createOpenAITranslator({ apiKey: '' });
  await assert.rejects(noKey({ frames: [FRAME] }), TranslatorUnavailableError);
});
