import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dateKey, followupGroups, referralMatches, referralMessage, shiftDate, statistics } from './domain.js';

test('analytics distinguish current statuses, historical milestones and submitted dates', () => {
  const now = new Date(2026, 0, 7);
  const apps = [
    { status: 'Wishlist', source: 'Careers page' },
    { status: 'Rejected', source: 'Referral', applicationDate: '2026-01-05', responseReached: 1, interviewReached: 1 },
    { status: 'Applied', source: 'LinkedIn', applicationDate: '2026-01-04' }
  ];
  const result = statistics(apps, now);
  assert.equal(result.total, 3);
  assert.equal(result.submitted, 2);
  assert.equal(result.interviewRate, 50);
  assert.equal(result.responseRate, 50);
  assert.equal(result.rejected, 1);
  assert.equal(result.weeks.at(-1).count, 1);
  assert.equal(result.weeks.at(-2).count, 1);
  assert.equal(statistics([], now).offerRate, 0);
});

test('referrals match normalized company names and provide editable template text', () => {
  const application = { company: 'Orbit Labs', status: 'Applied', role: 'Platform Intern', jobUrl: 'https://example.com/role' };
  const contact = { name: 'Maya Chen', company: '  ORBIT  Labs ' };
  assert.deepEqual(referralMatches([application, { ...application, status: 'Rejected' }], [contact]), [{ application, contact }]);
  assert.match(referralMessage(application, contact, 'request', 'Alex', 'We met at a career fair.'), /career fair\.[\s\S]+Role: https:\/\/example.com\/role[\s\S]+Alex$/);
  assert.match(referralMessage(application, contact, 'follow-up'), /follow up/);
});

test('follow-ups use local calendar boundaries and chronological ordering', () => {
  const beforeMidnight = new Date(2026, 11, 31, 23, 59);
  const first = { name: 'First', nextFollowUp: '2026-12-30' };
  const due = { name: 'Due', nextFollowUp: '2026-12-31' };
  const later = { name: 'Later', nextFollowUp: '2027-01-01' };
  const contacts = [later, due, first, { name: 'Unscheduled', nextFollowUp: '' }];
  assert.deepEqual(followupGroups(contacts, dateKey(beforeMidnight)), [
    ['Overdue', [first]], ['Today', [due]], ['Upcoming', [later]]
  ]);
  assert.deepEqual(followupGroups(contacts, dateKey(shiftDate(beforeMidnight, 1))), [
    ['Overdue', [first, due]], ['Today', [later]], ['Upcoming', []]
  ]);
});

test('dashboard totals, rates, trend dates, funnel and source totals agree', () => {
  const result = statistics([
    { status: 'Wishlist' },
    { status: 'Wishlist', responseReached: 1, interviewReached: 1 },
    { status: 'Assessment', source: 'Campus', assessmentReached: 1, responseReached: 1, applicationDate: '2026-12-28' },
    { status: 'Offer', source: 'Campus', interviewReached: 1, offerReached: 1, responseReached: 1, applicationDate: '2027-01-01' },
    { status: 'Rejected', source: 'Referral', responseReached: 1, applicationDate: '2026-12-27' },
    { status: 'Applied', source: 'Campus', applicationDate: '2027-01-02' }
  ], new Date(2027, 0, 1, 23, 59));
  assert.deepEqual([result.total, result.submitted, result.interviews, result.offers, result.rejected], [6, 5, 2, 1, 1]);
  assert.deepEqual([result.responseRate, result.interviewRate, result.offerRate], [80, 40, 20]);
  assert.deepEqual(result.distribution.map(item => item.count), [2, 1, 1, 0, 1, 1]);
  assert.deepEqual(result.funnel.map(item => item.count), [5, 1, 2, 1]);
  assert.deepEqual(result.sources.map(item => item.count), [3, 1, 1]);
  assert.deepEqual(result.weeks.slice(-2).map(item => [item.from, item.count]), [['2026-12-21', 1], ['2026-12-28', 2]]);
});
