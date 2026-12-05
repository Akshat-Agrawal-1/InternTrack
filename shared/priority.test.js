import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultPriorityWeights, dueExplanation, evaluatePriorities } from './priority.js';

const today = '2026-12-06';
const application = {
  id: 1, company: 'Orbit Labs', role: 'Software Intern', status: 'Assessment',
  applicationDate: '2026-11-29', deadline: '2026-12-06', importance: 4, completed: 0
};
const contact = { id: 1, name: 'Maya Chen', company: '  ORBIT  LABS ', referralStatus: 'Not requested', nextFollowUp: '2026-12-10' };

test('priority scoring gives a transparent capped weighted score across all six factors', () => {
  const [entry] = evaluatePriorities([application], [contact], defaultPriorityWeights, today).ranked;
  assert.equal(entry.score, 85);
  assert.deepEqual(entry.factors.map(({ key, points }) => [key, points]), [
    ['deadline', 30], ['referral', 15], ['followup', 11.25], ['stage', 12], ['inactivity', 5], ['importance', 11.25]
  ]);
  assert.match(entry.factors[2].detail, /Maya Chen · Due in 4 days/);

  const max = { ...application, importance: 5, status: 'Interview', deadline: '2026-12-05', applicationDate: '2026-10-01' };
  const result = evaluatePriorities([max], [{ ...contact, nextFollowUp: today }], defaultPriorityWeights, today);
  assert.equal(result.ranked[0].score, 100);
  assert.equal(result.deadlines.length, 0);
  assert.equal(result.followups[0].days, 0);
  assert.equal(dueExplanation(-1), 'Overdue by 1 day');
});

test('custom weights normalize and disable factors, and ties use the earliest deadline', () => {
  const weights = Object.fromEntries(Object.keys(defaultPriorityWeights).map(key => [key, key === 'importance' ? 7 : 0]));
  const list = [
    { ...application, id: 2, deadline: '2026-12-15' },
    { ...application, id: 3, importance: 5, deadline: '' },
    { ...application, id: 4, importance: 1, deadline: '' },
    { ...application, id: 5, deadline: '' },
    application
  ];
  const { ranked } = evaluatePriorities(list, [], weights, today);
  assert.deepEqual(ranked.map(item => [item.application.id, item.score]), [[3, 100], [1, 75], [2, 75], [5, 75], [4, 0]]);
  assert.equal(ranked[0].factors.find(item => item.key === 'deadline').maxPoints, 0);
});

test('completed, offered, and rejected apps are excluded from every recommendation, with contacts deduplicated', () => {
  const list = [
    application, { ...application, id: 2, deadline: '2026-12-13' },
    { ...application, id: 3, deadline: '2026-12-14' }, { ...application, id: 4, company: 'Closed', completed: 1 },
    { ...application, id: 5, company: 'Rejected', status: 'Rejected' },
    { ...application, id: 6, company: 'Offer', status: 'Offer' }
  ];
  const people = [contact, { ...contact, id: 2, company: 'Closed' }, { ...contact, id: 3, company: 'Rejected' },
    { ...contact, id: 4, company: 'Offer' }, { ...contact, id: 5, nextFollowUp: '2026-12-14' },
    { ...contact, id: 6, nextFollowUp: '' }, { ...contact, id: 7, nextFollowUp: '2026-12-05' }];
  const result = evaluatePriorities(list, people, defaultPriorityWeights, today);
  assert.deepEqual(result.ranked.map(entry => entry.application.id), [1, 2, 3]);
  assert.deepEqual(result.followups.map(entry => entry.contact.id), [7, 1]);
  assert.deepEqual(result.deadlines.map(entry => entry.application.id), [1, 2]);
});

test('latest application activity lowers staleness, and past referral outcomes add no availability points', () => {
  const localNoon = new Date(2026, 11, 6, 12).toISOString().slice(0, 19).replace('T', ' ');
  const current = { ...application, lastActivityAt: localNoon };
  const { ranked } = evaluatePriorities([current], [
    { ...contact, referralStatus: 'Declined' }, { ...contact, referralStatus: 'Referred' }
  ], defaultPriorityWeights, today);
  assert.equal(ranked[0].factors.find(factor => factor.key === 'referral').points, 0);
  assert.equal(ranked[0].factors.find(factor => factor.key === 'inactivity').points, 0);
  assert.equal(ranked[0].factors.find(factor => factor.key === 'inactivity').detail, 'Activity today');
});
