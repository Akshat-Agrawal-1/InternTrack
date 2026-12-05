import { dateKey, shiftDate } from '../shared/domain.js';
import { logActivity, writeRecord } from './database.js';
import { validateRecord } from './validation.js';

const examples = [
  ['Fable Systems', 'Platform Engineering Intern', 'Interview', 'Referral', -2],
  ['Orbit Labs', 'Software Engineering Intern', 'Assessment', 'Careers page', -3],
  ['Cinder Studio', 'Frontend Engineering Intern', 'Applied', 'LinkedIn', -5],
  ['Meridian Cloud', 'Infrastructure Intern', 'Offer', 'Campus', -9],
  ['Northstar Robotics', 'Robotics Software Intern', 'Applied', 'Careers page', -11],
  ['Patchwork AI', 'Machine Learning Intern', 'Rejected', 'Job board', -14],
  ['Fable Systems', 'Developer Tools Intern', 'Applied', 'Referral', -16],
  ['Kiteworks Research', 'Research Engineering Intern', 'Interview', 'Campus', -17],
  ['Signal Foundry', 'Data Engineering Intern', 'Applied', 'LinkedIn', -21],
  ['Vela Computing', 'Systems Engineering Intern', 'Assessment', 'Careers page', -22],
  ['Birch Networks', 'Network Engineering Intern', 'Rejected', 'Campus', -31],
  ['Orbit Labs', 'Product Engineering Intern', 'Wishlist', 'LinkedIn', null],
  ['Trellis Digital', 'Full Stack Intern', 'Wishlist', 'Job board', null],
  ['Nacre Data', 'Backend Engineering Intern', 'Offer', 'Referral', -39],
  ['Aster Dynamics', 'Firmware Engineering Intern', 'Applied', 'Campus', -48]
];

export function seedDemo(db, now = new Date()) {
  const day = offset => dateKey(shiftDate(now, offset));
  for (const [company, role, status, source, offset] of examples.toReversed()) {
    const item = validateRecord('applications', {
      company, role, status, source, location: offset === null ? 'Remote' : 'Hybrid',
      applicationDate: offset === null ? '' : day(offset),
      deadline: offset === null ? day(5) : status === 'Assessment' ? day(3) : ''
    });
    writeRecord(db, 'applications', item, null, 1);
  }
  for (const [name, company, designation, relationship, referralStatus, next] of [
    ['Maya Chen', 'Fable Systems', 'Platform Engineer', 'Connected', 'Requested', 0],
    ['Arjun Rao', 'Orbit Labs', 'Software Engineer', 'Reached out', 'Not requested', -1],
    ['Sam Rivera', 'Northstar Robotics', 'Robotics Engineer', 'In touch', 'Not requested', 3],
    ['Leah Park', 'Meridian Cloud', 'Infrastructure Engineer', 'Connected', 'Referred', null]
  ]) {
    writeRecord(db, 'contacts', validateRecord('contacts', {
      name, company, designation, university: 'Pioneer Institute of Technology', graduationYear: '2023',
      relationship, referralStatus, lastContacted: day(-4), nextFollowUp: next === null ? '' : day(next)
    }), null, 1);
  }
  logActivity(db, 'applications', 'Fable Systems moved to Interview', 1);
  logActivity(db, 'contacts', 'Referral requested from Maya Chen', 1);
  logActivity(db, 'applications', 'Added Orbit Labs · Software Engineering Intern', 1);
}
