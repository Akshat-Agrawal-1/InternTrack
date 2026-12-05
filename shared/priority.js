import { companyKey, dateKey } from './domain.js';

export const priorityFactors = [
  { key: 'deadline', label: 'Deadline urgency', weight: 30 },
  { key: 'referral', label: 'Referral availability', weight: 15 },
  { key: 'followup', label: 'Pending follow-ups', weight: 15 },
  { key: 'stage', label: 'Application stage', weight: 15 },
  { key: 'inactivity', label: 'Days since last activity', weight: 10 },
  { key: 'importance', label: 'Your importance rating', weight: 15 }
];
export const defaultPriorityWeights = Object.fromEntries(priorityFactors.map(({ key, weight }) => [key, weight]));
export const importanceLevels = ['Low', 'Somewhat low', 'Normal', 'High', 'Very high'];

const stageValues = { Wishlist: 0.35, Applied: 0.45, Assessment: 0.8, Interview: 1 };
const dayMs = 86400000;
const daysBetween = (from, to) => (Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / dayMs;
const within = (days, max) => days >= 0 && days <= max;
const soon = 7;

export const isActiveOpportunity = item => !item.completed && Object.hasOwn(stageValues, item.status);
const dayCount = days => days + (days === 1 ? ' day' : ' days');

export function dueExplanation(days) {
  if (days === 0) return 'Due today';
  if (days < 0) return 'Overdue by ' + dayCount(-days);
  return 'Due in ' + dayCount(days);
}

function activityDate(application, today) {
  const raw = application.lastActivityAt || application.createdAt;
  const timestamp = raw ? new Date(raw.replace(' ', 'T') + 'Z') : null;
  const candidates = [application.applicationDate, timestamp && Number.isFinite(+timestamp) ? dateKey(timestamp) : ''];
  return candidates.filter(date => date && date <= today).sort().at(-1);
}

function scoreApplication(application, contacts, weights, today) {
  const available = contacts.filter(contact => ['Not requested', 'Requested'].includes(contact.referralStatus));
  const followups = contacts.filter(contact => contact.nextFollowUp)
    .toSorted((a, b) => a.nextFollowUp.localeCompare(b.nextFollowUp));
  const next = followups[0];
  const daysToDeadline = application.deadline ? daysBetween(today, application.deadline) : null;
  const daysToFollowup = next ? daysBetween(today, next.nextFollowUp) : null;
  const latest = activityDate(application, today);
  const idleDays = latest ? daysBetween(latest, today) : 0;
  const importance = application.importance ?? 3;
  const values = {
    deadline: daysToDeadline === null ? [0, 'No deadline set'] :
      [Math.max(0, 1 - Math.max(0, daysToDeadline) / 14), dueExplanation(daysToDeadline)],
    referral: [available.length ? 1 : 0, available.length
      ? available.length + (available.length === 1 ? ' available contact' : ' available contacts') + ' at ' + application.company
      : 'No available referral contacts at ' + application.company],
    followup: next ? [daysToFollowup <= 0 ? 1 : daysToFollowup <= soon ? 0.75 : 0.25,
      next.name + ' · ' + dueExplanation(daysToFollowup) + (followups.length > 1 ? ' · ' + followups.length + ' scheduled' : '')]
      : [0, 'No pending follow-ups at this company'],
    stage: [stageValues[application.status], application.status + ' · ' + Math.round(stageValues[application.status] * 100) + '% of stage weight'],
    inactivity: [Math.min(idleDays / 14, 1), latest ? (idleDays ? dayCount(idleDays) + ' since last activity' : 'Activity today') : 'No recorded activity date'],
    importance: [(importance - 1) / 4, importanceLevels[importance - 1] + ' · ' + importance + '/5']
  };
  const weightTotal = priorityFactors.reduce((sum, { key }) => sum + weights[key], 0);
  const factors = priorityFactors.map(({ key, label }) => {
    const [value, detail] = values[key];
    const maxPoints = weightTotal ? 100 * weights[key] / weightTotal : 0;
    return { key, label, detail, points: maxPoints * value, maxPoints };
  });
  return { application, factors, daysToDeadline, score: Math.round(factors.reduce((total, factor) => total + factor.points, 0)) };
}

export function evaluatePriorities(applications, contacts, weights = defaultPriorityWeights, today = dateKey()) {
  const groups = Map.groupBy(contacts, contact => companyKey(contact.company));
  const ranked = applications.filter(isActiveOpportunity).map(application =>
    scoreApplication(application, groups.get(companyKey(application.company)) ?? [], weights, today))
    .sort((a, b) => b.score - a.score || (a.daysToDeadline ?? Infinity) - (b.daysToDeadline ?? Infinity) ||
      a.application.company.localeCompare(b.application.company) || a.application.id - b.application.id);

  const byCompany = Map.groupBy(ranked, entry => companyKey(entry.application.company));
  const followups = contacts.flatMap(contact => {
    if (!contact.nextFollowUp) return [];
    const days = daysBetween(today, contact.nextFollowUp);
    const opportunities = byCompany.get(companyKey(contact.company));
    return days <= soon && opportunities?.length ? [{ contact, days, opportunity: opportunities[0] }] : [];
  }).sort((a, b) => a.days - b.days || b.opportunity.score - a.opportunity.score || a.contact.id - b.contact.id);

  const deadlines = ranked.filter(entry => entry.daysToDeadline !== null && within(entry.daysToDeadline, soon))
    .sort((a, b) => a.daysToDeadline - b.daysToDeadline || b.score - a.score);
  return { ranked, followups, deadlines };
}
