import { referralStatuses, relationships, statuses } from '../shared/domain.js';

import { priorityFactors } from '../shared/priority.js';

export class InputError extends Error {}

export const fields = {
  applications: {
    company: { required: true }, role: { required: true }, location: {}, stipend: {},
    applicationDate: { type: 'date' }, deadline: { type: 'date' }, jobUrl: { type: 'url' },
    source: {}, status: { options: statuses, default: 'Wishlist' }, notes: { max: 10000 },
    importance: { type: 'integer', min: 1, max: 5, default: 3 }, completed: { type: 'boolean', default: false }
  },
  contacts: {
    name: { required: true }, company: { required: true }, designation: {}, university: {},
    graduationYear: { type: 'year' }, linkedinUrl: { type: 'url' }, email: { type: 'email' },
    relationship: { options: relationships, default: 'New' },
    referralStatus: { options: referralStatuses, default: 'Not requested' },
    lastContacted: { type: 'date' }, nextFollowUp: { type: 'date' }, notes: { max: 10000 }
  }
};

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(+date) && date.toISOString().slice(0, 10) === value;
}

export function validateValue(key, value, rule) {
  if (rule.type === 'integer') {
    if (!Number.isInteger(value) || value < rule.min || value > rule.max) {
      throw new InputError(key + ' must be a whole number from ' + rule.min + ' to ' + rule.max + '.');
    }
    return value;
  }
  if (rule.type === 'boolean') {
    if (typeof value !== 'boolean') throw new InputError(key + ' must be true or false.');
    return Number(value);
  }
  if (typeof value !== 'string') throw new InputError(key + ' must be text.');
  const cleaned = value.trim();
  if (cleaned.length > (rule.max ?? (rule.type === 'url' ? 2048 : 250))) throw new InputError(key + ' is too long.');
  if (rule.required && !cleaned) throw new InputError(key + ' is required.');
  if (rule.options && !rule.options.includes(cleaned)) throw new InputError('Invalid ' + key + '.');
  if (cleaned) {
    if (rule.type === 'date' && !validDate(cleaned)) throw new InputError('Enter a valid date for ' + key + '.');
    if (rule.type === 'year' && !/^(19|20|21)\d{2}$/.test(cleaned)) throw new InputError('Enter a four-digit graduation year.');
    if (rule.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) throw new InputError('Enter a valid email address.');
    if (rule.type === 'url') {
      const url = URL.parse(cleaned);
      if (!url || !['http:', 'https:'].includes(url.protocol)) throw new InputError('Enter an HTTP or HTTPS URL for ' + key + '.');
    }
  }
  return cleaned;
}

export function validateRecord(type, input, prior = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new InputError('Expected a record.');
  return Object.fromEntries(Object.entries(fields[type]).map(([key, rule]) => {
    const existing = prior[key] ?? rule.default ?? '';
    const value = Object.hasOwn(input, key) ? input[key] : rule.type === 'boolean' ? Boolean(existing) : existing;
    return [key, validateValue(key, value, rule)];
  }));
}


export function validatePriorityWeights(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length !== priorityFactors.length) {
    throw new InputError('Provide one weight for each of the six priority factors.');
  }
  const weights = Object.fromEntries(priorityFactors.map(({ key, label }) =>
    [key, validateValue(label, input[key], { type: 'integer', min: 0, max: 100 })]));
  if (!Object.values(weights).some(Boolean)) throw new InputError('At least one priority weight must be greater than zero.');
  return weights;
}
