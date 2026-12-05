import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultPriorityWeights } from '../shared/priority.js';
import { fields } from './validation.js';

const defaultPath = fileURLToPath(new URL('./data/interntrack.sqlite', import.meta.url));

export function openDatabase(path = process.env.INTERNTRACK_DB || defaultPath) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company TEXT NOT NULL, role TEXT NOT NULL, location TEXT NOT NULL, stipend TEXT NOT NULL,
      applicationDate TEXT NOT NULL, deadline TEXT NOT NULL, jobUrl TEXT NOT NULL,
      source TEXT NOT NULL, status TEXT NOT NULL, notes TEXT NOT NULL,
      assessmentReached INTEGER NOT NULL DEFAULT 0, interviewReached INTEGER NOT NULL DEFAULT 0,
      offerReached INTEGER NOT NULL DEFAULT 0, responseReached INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, demo INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS priority_settings (
      factor TEXT PRIMARY KEY, weight INTEGER NOT NULL CHECK(weight BETWEEN 0 AND 100)
    );
    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL, company TEXT NOT NULL, designation TEXT NOT NULL, university TEXT NOT NULL,
      graduationYear TEXT NOT NULL, linkedinUrl TEXT NOT NULL, email TEXT NOT NULL, relationship TEXT NOT NULL,
      referralStatus TEXT NOT NULL, lastContacted TEXT NOT NULL, nextFollowUp TEXT NOT NULL, notes TEXT NOT NULL,
      createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, demo INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS followup_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT, contactId INTEGER NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
      dueDate TEXT NOT NULL, completedDate TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS activity (
      id INTEGER PRIMARY KEY AUTOINCREMENT, entity TEXT NOT NULL, message TEXT NOT NULL,
      createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, demo INTEGER NOT NULL DEFAULT 0
    );
  `);
  transaction(db, () => {
    const columns = new Set(db.prepare('PRAGMA table_info(applications)').all().map(column => column.name));
    if (!columns.has('importance')) db.exec('ALTER TABLE applications ADD COLUMN importance INTEGER NOT NULL DEFAULT 3 CHECK(importance BETWEEN 1 AND 5)');
    if (!columns.has('completed')) db.exec('ALTER TABLE applications ADD COLUMN completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0, 1))');
    if (!columns.has('lastActivityAt')) db.exec("ALTER TABLE applications ADD COLUMN lastActivityAt TEXT NOT NULL DEFAULT ''");
  });
  return db;
}

export function transaction(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function writeRecord(db, type, record, prior = null, demo = 0) {
  const values = { ...record };
  if (type === 'applications') {
    const changed = prior && Object.keys(record).some(key => !['importance', 'completed'].includes(key) && prior[key] !== record[key]);
    if (changed) values.lastActivityAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
    values.assessmentReached = Number(Boolean(prior?.assessmentReached || record.status === 'Assessment'));
    values.interviewReached = Number(Boolean(prior?.interviewReached || ['Interview', 'Offer'].includes(record.status)));
    values.offerReached = Number(Boolean(prior?.offerReached || record.status === 'Offer'));
    values.responseReached = Number(Boolean(prior?.responseReached || ['Assessment', 'Interview', 'Offer', 'Rejected'].includes(record.status)));
  }
  const keys = Object.keys(values);
  const parameters = Object.values(values);
  if (prior) {
    db.prepare(`UPDATE ${type} SET ${keys.map(key => key + ' = ?').join(', ')} WHERE id = ?`)
      .run(...parameters, prior.id);
    return db.prepare(`SELECT * FROM ${type} WHERE id = ?`).get(prior.id);
  }
  const result = db.prepare(`INSERT INTO ${type} (${keys.join(', ')}, demo) VALUES (${keys.map(() => '?').join(', ')}, ?)`)
    .run(...parameters, demo);
  return db.prepare(`SELECT * FROM ${type} WHERE id = ?`).get(result.lastInsertRowid);
}

export function readPriorityWeights(db) {
  const saved = db.prepare('SELECT factor, weight FROM priority_settings').all();
  return { ...defaultPriorityWeights, ...Object.fromEntries(saved.map(row => [row.factor, row.weight])) };
}

export function savePriorityWeights(db, weights) {
  return transaction(db, () => {
    const upsert = db.prepare(`INSERT INTO priority_settings (factor, weight) VALUES (?, ?)
      ON CONFLICT(factor) DO UPDATE SET weight = excluded.weight`);
    for (const [factor, weight] of Object.entries(weights)) upsert.run(factor, weight);
    return readPriorityWeights(db);
  });
}

export function logActivity(db, type, message, demo = 0) {
  db.prepare('INSERT INTO activity (entity, message, demo) VALUES (?, ?, ?)').run(type, message, demo);
}

export function exportApplications(db) {
  const columns = Object.keys(fields.applications);
  const escape = value => {
    const text = String(value ?? '');
    const safe = /^(?:\s*[=+@-]|[\t\r\n])/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return [columns.join(','), ...db.prepare('SELECT * FROM applications ORDER BY id DESC').all()
    .map(row => columns.map(column => escape(row[column])).join(','))].join('\r\n') + '\r\n';
}
