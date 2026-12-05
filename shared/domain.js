export const statuses = ['Wishlist', 'Applied', 'Assessment', 'Interview', 'Offer', 'Rejected'];
export const relationships = ['New', 'Reached out', 'Connected', 'In touch'];
export const referralStatuses = ['Not requested', 'Requested', 'Referred', 'Declined'];
export const sources = ['Careers page', 'LinkedIn', 'Referral', 'Campus', 'Job board', 'Other'];
export const colors = ['#8893ac', '#8a77ff', '#54b7f6', '#f3b563', '#46d7a1', '#f07c92'];

export function dateKey(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((value, index) => String(value).padStart(index === 0 ? 4 : 2, '0')).join('-');
}

export function shiftDate(date, days) {
  const shifted = new Date(date);
  shifted.setDate(shifted.getDate() + days);
  return shifted;
}

export function statistics(applications, now = new Date()) {
  const submitted = applications.filter(item => item.status !== 'Wishlist' || item.applicationDate || item.responseReached);
  const count = stage => applications.filter(item => item.status === stage).length;
  const percent = total => submitted.length ? Math.round(total / submitted.length * 100) : 0;
  const interviews = submitted.filter(item => item.interviewReached).length;
  const offers = submitted.filter(item => item.offerReached).length;
  const today = dateKey(now);
  const start = shiftDate(now, -((now.getDay() + 6) % 7));
  const weeks = Array.from({ length: 8 }, (_, index) => {
    const week = shiftDate(start, (index - 7) * 7);
    const from = dateKey(week);
    const to = dateKey(shiftDate(week, 7));
    return {
      from,
      label: week.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      count: submitted.filter(item => item.applicationDate && item.applicationDate >= from && item.applicationDate < to && item.applicationDate <= today).length
    };
  });
  const breakdown = Map.groupBy(submitted, item => item.source || 'Unspecified');
  return {
    total: applications.length, submitted: submitted.length, interviews, offers, rejected: count('Rejected'),
    responseRate: percent(submitted.filter(item => item.responseReached).length),
    interviewRate: percent(interviews), offerRate: percent(offers),
    distribution: statuses.map((name, index) => ({ name, count: count(name), color: colors[index] })),
    funnel: [
      { name: 'Submitted', count: submitted.length },
      { name: 'Assessment', count: submitted.filter(item => item.assessmentReached).length },
      { name: 'Interview', count: interviews },
      { name: 'Offer', count: offers }
    ],
    weeks,
    sources: Array.from(breakdown, ([name, items]) => ({ name, count: items.length })).sort((a, b) => b.count - a.count)
  };
}

export function followupGroups(contacts, today = dateKey()) {
  const scheduled = contacts.filter(item => item.nextFollowUp).toSorted((a, b) => a.nextFollowUp.localeCompare(b.nextFollowUp));
  return [
    ['Overdue', scheduled.filter(item => item.nextFollowUp < today)],
    ['Today', scheduled.filter(item => item.nextFollowUp === today)],
    ['Upcoming', scheduled.filter(item => item.nextFollowUp > today)]
  ];
}

export function companyKey(value) {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function referralMatches(applications, contacts) {
  const companies = Map.groupBy(contacts, item => companyKey(item.company));
  return applications.flatMap(application => application.completed || ['Rejected', 'Offer'].includes(application.status) ? [] :
    (companies.get(companyKey(application.company)) || []).map(contact => ({ application, contact })));
}

export function referralMessage(application, contact, kind, sender = '', context = '') {
  const greeting = 'Hi ' + contact.name.trim().split(/\s+/)[0] + ',\n\n';
  const role = /\bintern(?:ship)?\b/i.test(application.role) ? application.role : application.role + ' internship';
  const body = kind === 'follow-up'
    ? 'I wanted to follow up on my note about the ' + role + ' at ' + application.company + '. If you have time, I’d appreciate any advice on the application or whether a referral might be possible.'
    : 'I’m interested in the ' + role + ' at ' + application.company + '. Since you work there, would you be open to sharing any advice about the role or referring me if you think I’d be a good fit? I’d be happy to share my résumé.';
  return greeting + body + (context ? '\n\n' + context : '') +
    (application.jobUrl ? '\n\nRole: ' + application.jobUrl : '') +
    '\n\nThanks for your time,\n' + (sender || '[Your name]');
}
