import express from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { logActivity, transaction, writeRecord, exportApplications, readPriorityWeights, savePriorityWeights } from './database.js';
import { seedDemo } from './demo.js';
import { InputError, validateRecord, validateValue, validatePriorityWeights } from './validation.js';
import { dateKey } from '../shared/domain.js';

function notFound(res) {
  return res.status(404).json({ error: 'Record not found.' });
}

export function createApp(db, staticDirectory) {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!['GET', 'HEAD'].includes(req.method)) {
      const origin = req.get('origin');
      if (origin && !/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(origin)) {
        return res.status(403).json({ error: 'InternTrack only accepts local requests.' });
      }
      if (!req.is('application/json')) return res.status(415).json({ error: 'Expected application/json.' });
    }
    next();
  });
  app.use('/api', express.json({ limit: '64kb' }));

  app.get('/api/workspace', (_req, res) => res.json({
    priorityWeights: readPriorityWeights(db),
    applications: db.prepare('SELECT * FROM applications ORDER BY id DESC').all(),
    contacts: db.prepare('SELECT * FROM contacts ORDER BY id DESC').all(),
    completedFollowups: db.prepare(`SELECT history.*, contacts.name, contacts.company
      FROM followup_history history JOIN contacts ON contacts.id = history.contactId
      ORDER BY history.completedDate DESC, history.id DESC`).all(),
    hasDemo: Boolean(db.prepare(`SELECT 1 FROM applications WHERE demo = 1
      UNION ALL SELECT 1 FROM contacts WHERE demo = 1
      UNION ALL SELECT 1 FROM activity WHERE demo = 1 LIMIT 1`).get()),
    activity: db.prepare('SELECT * FROM activity ORDER BY id DESC LIMIT 20').all()
  }));

  app.get('/api/priority-weights', (_req, res) => res.json(readPriorityWeights(db)));
  app.put('/api/priority-weights', (req, res) => {
    res.json(savePriorityWeights(db, validatePriorityWeights(req.body)));
  });

  app.get('/api/applications/export', (_req, res) => {
    res.attachment('interntrack-applications.csv').type('text/csv').send(exportApplications(db));
  });

  for (const type of ['applications', 'contacts']) {
    const base = '/api/' + type;
    const find = id => /^\d+$/.test(id) ? db.prepare(`SELECT * FROM ${type} WHERE id = ?`).get(id) : undefined;
    const label = item => type === 'applications' ? item.company + ' · ' + item.role : item.name;
    app.get(base, (_req, res) => res.json(db.prepare(`SELECT * FROM ${type} ORDER BY id DESC`).all()));
    app.get(base + '/:id', (req, res) => {
      const item = find(req.params.id);
      return item ? res.json(item) : notFound(res);
    });
    app.post(base, (req, res) => {
      const record = validateRecord(type, req.body);
      const result = transaction(db, () => {
        const item = writeRecord(db, type, record);
        logActivity(db, type, 'Added ' + label(item));
        return item;
      });
      res.status(201).json(result);
    });
    app.patch(base + '/:id', (req, res) => {
      const result = transaction(db, () => {
        const prior = find(req.params.id);
        if (!prior) return null;
        const item = writeRecord(db, type, validateRecord(type, req.body, prior), prior);
        const message = item.status !== prior.status ? item.company + ' moved to ' + item.status
          : item.referralStatus !== prior.referralStatus ? item.name + ' · Referral ' + item.referralStatus.toLowerCase()
          : 'Updated ' + label(item);
        logActivity(db, type, message, item.demo);
        return item;
      });
      return result ? res.json(result) : notFound(res);
    });
    app.delete(base + '/:id', (req, res) => {
      const removed = transaction(db, () => {
        const item = find(req.params.id);
        if (!item) return false;
        db.prepare(`DELETE FROM ${type} WHERE id = ?`).run(item.id);
        logActivity(db, type, 'Removed ' + label(item), item.demo);
        return true;
      });
      return removed ? res.sendStatus(204) : notFound(res);
    });
  }

  app.post('/api/contacts/:id/followups/complete', (req, res) => {
    if (!/^\d+$/.test(req.params.id)) return notFound(res);
    const due = validateValue('dueDate', req.body?.dueDate, { required: true, type: 'date' });
    const completed = validateValue('completedDate', req.body?.completedDate ?? dateKey(), { required: true, type: 'date' });
    const result = transaction(db, () => {
      const contact = db.prepare('SELECT * FROM contacts WHERE id = ?').get(req.params.id);
      if (!contact) return null;
      if (contact.nextFollowUp !== due) return false;
      db.prepare('INSERT INTO followup_history (contactId, dueDate, completedDate) VALUES (?, ?, ?)')
        .run(contact.id, due, completed);
      db.prepare("UPDATE contacts SET nextFollowUp = '', lastContacted = MAX(lastContacted, ?) WHERE id = ?")
        .run(completed, contact.id);
      logActivity(db, 'contacts', 'Completed follow-up with ' + contact.name, contact.demo);
      return true;
    });
    if (result === null) return notFound(res);
    if (!result) return res.status(409).json({ error: 'This follow-up has already changed. Reload the workspace.' });
    res.sendStatus(204);
  });

  app.post('/api/demo', (_req, res) => {
    const inserted = transaction(db, () => {
      if (db.prepare('SELECT 1 FROM applications WHERE demo = 1 UNION ALL SELECT 1 FROM contacts WHERE demo = 1 LIMIT 1').get()) return false;
      seedDemo(db);
      return true;
    });
    if (!inserted) return res.status(409).json({ error: 'Demo data is already loaded.' });
    res.status(201).end();
  });

  app.delete('/api/demo', (_req, res) => {
    transaction(db, () => db.exec('DELETE FROM applications WHERE demo = 1; DELETE FROM contacts WHERE demo = 1; DELETE FROM activity WHERE demo = 1;'));
    res.sendStatus(204);
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'API endpoint not found.' }));
  if (staticDirectory && existsSync(join(staticDirectory, 'index.html'))) {
    app.use(express.static(staticDirectory));
    app.get('*', (_req, res) => res.sendFile(join(staticDirectory, 'index.html')));
  }
  app.use((error, _req, res, _next) => {
    if (error instanceof InputError) return res.status(400).json({ error: error.message });
    if (error.status === 400) return res.status(400).json({ error: 'Invalid JSON.' });
    if (error.status === 415) return res.status(415).json({ error: 'Unsupported JSON encoding or charset.' });
    if (error.status === 413) return res.status(413).json({ error: 'Request is too large.' });
    console.error(error);
    res.status(500).json({ error: 'The workspace could not complete this request.' });
  });
  return app;
}
