import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { defaultPriorityWeights } from '../shared/priority.js';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from './app.js';
import { openDatabase } from './database.js';

test('REST workflows preserve records, status history, follow-ups and personal data', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'interntrack-test-'));
  const path = join(directory, 'app.sqlite');
  const db = openDatabase(path);
  const server = createApp(db).listen(0, '127.0.0.1');
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    db.close();
    await rm(directory, { recursive: true, force: true });
  });
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  async function request(route, method = 'GET', body = {}, expected = 200) {
    const response = await fetch(base + route, {
      method,
      ...(method === 'GET' ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    });
    const text = await response.text();
    assert.equal(response.status, expected, text);
    return response.headers.get('content-type')?.includes('application/json') ? JSON.parse(text) : text;
  }

  const company = "O'Reilly; SQLite";
  const { id } = await request('/applications', 'POST', { company, role: '=2+2', status: 'Applied', applicationDate: '2026-01-01' }, 201);
  await request('/applications', 'POST', { company, role: 'Intern', deadline: '2026-02-30' }, 400);
  await request('/applications/' + id, 'PATCH', { jobUrl: 'javascript:void(0)' }, 400);
  await request('/applications/' + id, 'PATCH', { status: 'Imaginary' }, 400);
  await request('/applications/' + id, 'PATCH', { status: 'Interview' });
  await request('/applications/' + id, 'PATCH', { status: 'Rejected' });
  const record = await request('/applications/' + id);
  assert.equal(record.company, company);
  assert.equal(record.interviewReached, 1);
  assert.equal(record.status, 'Rejected');
  const reopened = openDatabase(path);
  assert.equal(reopened.prepare('SELECT status FROM applications WHERE id = ?').get(id).status, 'Rejected');
  reopened.close();
  const csv = await request('/applications/export');
  assert.match(csv, /"'=2\+2"/);

  const contact = await request('/contacts', 'POST', { name: 'Avery Kelly', company, nextFollowUp: '2026-01-02' }, 201);
  const route = '/contacts/' + contact.id;
  await request(route, 'PATCH', { nextFollowUp: '2026-01-03', referralStatus: 'Requested' });
  await request(route + '/followups/complete', 'POST', { dueDate: '2026-01-02' }, 409);
  const completion = { dueDate: '2026-01-03', completedDate: '2026-01-04' };
  await request(route + '/followups/complete', 'POST', completion, 204);
  await request(route + '/followups/complete', 'POST', completion, 409);
  assert.equal((await request(route)).nextFollowUp, '');
  assert.equal((await request(route)).lastContacted, '2026-01-04');
  assert.equal((await request('/workspace')).completedFollowups.length, 1);

  await request('/demo', 'POST', {}, 201);
  await request('/demo', 'POST', {}, 409);
  assert.ok((await request('/applications')).length > 1);
  await request('/demo', 'DELETE', {}, 204);
  assert.equal((await request('/applications')).length, 1);
  assert.equal((await request('/contacts')).length, 1);
  await request(route, 'DELETE', {}, 204);
  await request(route, 'GET', null, 404);
  assert.equal((await request('/workspace')).completedFollowups.length, 0);
  await request('/applications/' + id, 'DELETE', {}, 204);
  assert.equal((await request('/applications')).length, 0);
});

test('REST error responses and complete SQLite restart', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'interntrack-restart-'));
  const path = join(directory, 'app.sqlite');
  let db;
  let server;
  async function start() {
    db = openDatabase(path);
    server = createApp(db).listen(0, '127.0.0.1');
    await once(server, 'listening');
    return 'http://127.0.0.1:' + server.address().port + '/api';
  }
  async function stop() {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    if (db) { db.close(); db = null; }
  }
  t.after(async () => { await stop(); await rm(directory, { recursive: true, force: true }); });

  // Create a database with the original applications schema before opening it through the app.
  const legacy = new DatabaseSync(path);
  legacy.exec(`CREATE TABLE applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT, company TEXT NOT NULL, role TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT '', stipend TEXT NOT NULL DEFAULT '', applicationDate TEXT NOT NULL DEFAULT '',
    deadline TEXT NOT NULL DEFAULT '', jobUrl TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Wishlist', notes TEXT NOT NULL DEFAULT '',
    assessmentReached INTEGER NOT NULL DEFAULT 0, interviewReached INTEGER NOT NULL DEFAULT 0,
    offerReached INTEGER NOT NULL DEFAULT 0, responseReached INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, demo INTEGER NOT NULL DEFAULT 0
  ); INSERT INTO applications (company, role) VALUES ('Legacy', 'Intern');`);
  legacy.close();
  let base = await start();
  async function send(route, method, raw, expected, headers = {}) {
    const response = await fetch(base + route, {
      method,
      ...(raw === undefined ? {} : { body: raw, headers: { 'Content-Type': 'application/json', ...headers } })
    });
    assert.equal(response.status, expected, await response.clone().text());
    return response;
  }
  const json = JSON.stringify;
  const prior = await (await send('/applications/1', 'GET', undefined, 200)).json();
  assert.deepEqual([prior.company, prior.importance, prior.completed, prior.lastActivityAt], ['Legacy', 3, 0, '']);
  const importanceEdit = await (await send('/applications/1', 'PATCH', json({ importance: 2 }), 200)).json();
  assert.equal(importanceEdit.lastActivityAt, '');
  await send('/applications/1', 'DELETE', '{}', 204);

  const initial = await (await send('/priority-weights', 'GET', undefined, 200)).json();
  assert.deepEqual(initial, defaultPriorityWeights);
  const weights = { ...initial, deadline: 0, importance: 100 };
  await send('/priority-weights', 'PUT', '{}', 400);
  await send('/priority-weights', 'PUT', json({ ...initial, deadline: 1.5 }), 400);
  await send('/priority-weights', 'PUT', json({ ...initial, deadline: 101 }), 400);
  await send('/priority-weights', 'PUT', json(Object.fromEntries(Object.keys(initial).map(key => [key, 0]))), 400);
  const savedWeights = await (await send('/priority-weights', 'PUT', json(weights), 200)).json();
  assert.deepEqual(savedWeights, weights);
  await send('/unknown-route', 'GET', undefined, 404);
  for (const type of ['contacts', 'applications']) {
    await send('/' + type + '/missing', 'GET', undefined, 404);
    await send('/' + type + '/99999', 'PATCH', '{}', 404);
    await send('/' + type + '/99999', 'DELETE', '{}', 404);
    await send('/' + type, 'POST', '{}', 400);
    await send('/' + type, 'POST', '[]', 400);
    await send('/' + type, 'POST', '{', 400);
    await send('/' + type, 'POST', '{}', 403, { Origin: 'https://example.com' });
    await send('/' + type, 'POST', '{}', 415, { 'Content-Type': 'text/plain' });
    await send('/' + type, 'POST', '{}', 415, { 'Content-Type': 'application/json; charset=latin1' });
    await send('/' + type, 'POST', json({ notes: 'x'.repeat(70000) }), 413);
  }
  await send('/contacts', 'POST', json({ name: 'Avery', company: 'Arc', nextFollowUp: '0000-01-01' }), 400);
  await send('/contacts/missing/followups/complete', 'POST', '{}', 404);
  await send('/contacts/99999/followups/complete', 'POST', json({ dueDate: '2028-02-29' }), 404);
  const contact = await (await send('/contacts', 'POST', json({
    name: 'Avery', company: 'Arc', nextFollowUp: '2028-02-29', lastContacted: '2028-03-05'
  }), 201)).json();
  await send('/contacts/' + contact.id + '/followups/complete', 'POST', json({ dueDate: '2028-02-29', completedDate: '2028-03-01' }), 204);
  const application = await (await send('/applications', 'POST', json({ company: 'Arc', role: 'Intern', status: 'Assessment' }), 201)).json();
  await send('/applications/' + application.id, 'PATCH', json({ importance: 6 }), 400);
  await send('/applications/' + application.id, 'PATCH', json({ completed: 'true' }), 400);
  await send('/applications/' + application.id, 'PATCH', json({ status: 'Offer', importance: 5, completed: true }), 200);
  const demo = await send('/demo', 'POST', '{}', 201);
  assert.equal(await demo.text(), '');

  await stop();
  base = await start();
  const response = await send('/workspace', 'GET', undefined, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const workspace = await response.json();
  assert.equal(workspace.hasDemo, true);
  assert.deepEqual(workspace.priorityWeights, weights);
  assert.equal(workspace.completedFollowups[0].dueDate, '2028-02-29');
  assert.equal(workspace.contacts.find(item => item.id === contact.id).lastContacted, '2028-03-05');
  const saved = workspace.applications.find(item => item.id === application.id);
  assert.deepEqual([saved.status, saved.assessmentReached, saved.interviewReached, saved.offerReached], ['Offer', 1, 1, 1]);
  assert.deepEqual([saved.importance, saved.completed], [5, 1]);
  assert.match(saved.lastActivityAt, /^\d{4}-\d{2}-\d{2} /);
  const reopenedApp = await (await send('/applications/' + application.id, 'PATCH', json({ completed: false }), 200)).json();
  assert.equal(reopenedApp.completed, 0);
  assert.equal(reopenedApp.lastActivityAt, saved.lastActivityAt);
  assert.ok(workspace.activity.some(entry => entry.message === 'Arc moved to Offer'));
  const csv = await send('/applications/export', 'GET', undefined, 200);
  assert.match(csv.headers.get('content-disposition'), /interntrack-applications\.csv/);
  await send('/demo', 'DELETE', '{}', 204);
  await send('/demo', 'DELETE', '{}', 204);
  const cleared = await (await send('/workspace', 'GET', undefined, 200)).json();
  assert.equal(cleared.hasDemo, false);
  assert.equal(cleared.applications.length, 1);
  assert.equal(cleared.contacts.length, 1);
  assert.equal(cleared.completedFollowups.length, 1);
  assert.deepEqual(cleared.priorityWeights, weights);
  assert.ok(cleared.activity.every(entry => !entry.demo));
});
