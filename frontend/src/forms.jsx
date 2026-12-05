import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { dateKey, referralStatuses, relationships, sources, statuses } from '../../shared/domain.js';
import { importanceLevels } from '../../shared/priority.js';
import { Button, Modal, Select } from './ui.jsx';

const schemes = {
  applications: [
    ['company', 'Company', 'text', true], ['role', 'Role', 'text', true], ['location', 'Location'], ['stipend', 'Stipend'],
    ['applicationDate', 'Application date', 'date'], ['deadline', 'Deadline', 'date'], ['jobUrl', 'Job URL', 'url'],
    ['source', 'Source', ['', ...sources]], ['status', 'Status', statuses], ['notes', 'Notes', 'textarea']
  ],
  contacts: [
    ['name', 'Name', 'text', true], ['company', 'Company', 'text', true], ['designation', 'Designation'], ['university', 'University'],
    ['graduationYear', 'Graduation year', 'year'], ['email', 'Email', 'email'], ['linkedinUrl', 'LinkedIn URL', 'url'],
    ['relationship', 'Relationship', relationships], ['referralStatus', 'Referral status', referralStatuses],
    ['lastContacted', 'Last contacted', 'date'], ['nextFollowUp', 'Next follow-up', 'date'], ['notes', 'Notes', 'textarea']
  ]
};

function Field({ name, label, type = 'text', required, value, change }) {
  const props = { name, value, required, onChange: event => change(name, event.target.value) };
  return <label className={type === 'textarea' ? 'wide' : ''}>{label}{required && <span className="required"> *</span>}
    {Array.isArray(type) ? <Select label={label} {...props} options={(value && !type.includes(value) ? [...type, value] : type)
      .map(option => ({ value: option, label: option || 'Select a source' }))} />
      : type === 'textarea' ? <textarea {...props} rows={4} maxLength={10000} />
      : <input {...props} type={type === 'year' ? 'text' : type} maxLength={type === 'year' ? 4 : type === 'url' ? 2048 : 250}
        inputMode={type === 'year' ? 'numeric' : undefined} pattern={type === 'year' ? '(19|20|21)[0-9]{2}' : undefined}
        placeholder={type === 'url' ? 'https://…' : type === 'year' ? '2024' : undefined} />}
  </label>;
}

const importanceOptions = importanceLevels.map((label, index) => ({ value: String(index + 1), label }));

export function RecordForm({ type, item, preset, onSave, onClose, busy, error }) {
  const [values, setValues] = useState(() => item ? Object.fromEntries(schemes[type].map(([key]) => [key, item[key]])) :
    (type === 'applications' ? { status: preset || 'Wishlist', applicationDate: preset && preset !== 'Wishlist' ? dateKey() : '' }
      : { relationship: 'New', referralStatus: 'Not requested' }));
  const change = (name, value) => setValues(previous => {
    const next = { ...previous, [name]: value };
    if (previous.status === 'Wishlist' && name === 'status' && !previous.applicationDate && value !== 'Wishlist') next.applicationDate = dateKey();
    return next;
  });
  const noun = type === 'applications' ? 'application' : 'contact';
  return <Modal title={(item ? 'Edit ' : 'New ') + noun} onClose={onClose}>
    <form onSubmit={event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const record = Object.fromEntries(fields);
      if (type === 'applications') {
        record.importance = Number(record.importance);
        record.completed = fields.has('completed');
      }
      onSave(record);
    }}>
      <div className="form-grid">{schemes[type].map(([name, label, fieldType, required]) => <Field key={name}
        name={name} label={label} type={fieldType} required={required} value={values[name] ?? ''} change={change} />)}
        {type === 'applications' && <>
          <label>Priority importance<Select label="Priority importance" name="importance" options={importanceOptions} defaultValue={String(item?.importance ?? 3)} /></label>
          <label className="completed-field"><input type="checkbox" name="completed" defaultChecked={Boolean(item?.completed)} /> Mark as completed</label>
        </>}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <footer className="modal-actions"><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" disabled={busy}>{item ? 'Save changes' : 'Create ' + noun}</Button></footer>
    </form>
  </Modal>;
}

export function Reschedule({ item, onSave, onClose, busy, error }) {
  const [date, setDate] = useState(item.nextFollowUp);
  return <Modal title="Reschedule follow-up" description={item.name + ' · ' + item.company} onClose={onClose}>
    <form onSubmit={event => { event.preventDefault(); onSave(new FormData(event.currentTarget).get('nextFollowUp')); }}>
      <div className="form-grid"><label className="wide">New follow-up date<input required name="nextFollowUp" type="date" value={date} onChange={event => setDate(event.target.value)} /></label></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <footer className="modal-actions"><Button onClick={onClose}>Cancel</Button><Button type="submit" icon={CalendarDays} variant="primary" disabled={busy}>Save date</Button></footer>
    </form>
  </Modal>;
}

export function Confirm({ title, description, action, onConfirm, onClose, busy, error }) {
  return <Modal title={title} description={description} onClose={onClose}>
    {error && <p className="form-error" role="alert">{error}</p>}
    <footer className="modal-actions"><Button onClick={onClose}>Cancel</Button><Button variant="danger" onClick={onConfirm} disabled={busy}>{action}</Button></footer>
  </Modal>;
}
