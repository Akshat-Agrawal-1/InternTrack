import { useState } from 'react';
import { CalendarDays, Check, Clock3, Copy, Handshake, Mail, Pencil, Plus, Send, Trash2, Users } from 'lucide-react';
import { followupGroups, referralMatches, referralMessage, referralStatuses, relationships } from '../../shared/domain.js';
import { matchesSearch, applicationKeys } from './applications.jsx';
import { Avatar, Button, Empty, External, Modal, Panel, Select, Status, formatDate } from './ui.jsx';

export const contactKeys = ['name', 'company', 'designation', 'university', 'email', 'relationship', 'referralStatus', 'notes'];

export function Contacts({ search, items, query, add, edit, remove }) {
  const [relationship, setRelationship] = useState('');
  const filtered = items.filter(item => matchesSearch(item, query, contactKeys) && (!relationship || item.relationship === relationship));
  return <>
    <div className="intro"><div><h1>Alumni network</h1><p>Keep track of professional connections and referral progress.</p></div><Button icon={Plus} variant="primary" onClick={add}>New contact</Button></div>
    <div className="toolbar"><div className="toolbar-group">{search}<Select label="Filter by relationship" options={[{ value: '', label: 'All relationships' }, ...relationships]} value={relationship} onChange={event => setRelationship(event.target.value)} /></div><span className="muted">{filtered.length} of {items.length} contacts</span></div>
    {filtered.length ? <div className="contact-grid">{filtered.map(item => <article className="panel contact-card" key={item.id}>
      <header><Avatar name={item.name} person /><div><h2>{item.name}</h2><p>{[item.designation, item.company].filter(Boolean).join(' · ')}</p></div>
        <div className="row-actions"><Button icon={Pencil} onClick={() => edit(item)} aria-label={'Edit ' + item.name} title="Edit" />
          <Button icon={Trash2} onClick={() => remove(item)} aria-label={'Delete ' + item.name} title="Delete" /></div></header>
      <p className="contact-school">{[item.university, item.graduationYear].filter(Boolean).join(' · ') || 'University unspecified'}</p>
      <div className="contact-statuses"><Status value={item.relationship} /><Status value={item.referralStatus} /></div>
      <dl><div><dt>Last contacted</dt><dd>{formatDate(item.lastContacted)}</dd></div><div><dt>Next follow-up</dt><dd>{formatDate(item.nextFollowUp)}</dd></div></dl>
      {item.notes && <p className="contact-notes">{item.notes}</p>}
      {(item.linkedinUrl || item.email) && <footer><External url={item.linkedinUrl} label={'Open LinkedIn for ' + item.name} />
        {item.email && <a className="button icon-button" href={'mailto:' + item.email} aria-label={'Email ' + item.name} title={item.email}><Mail size={15} /></a>}</footer>}
    </article>)}</div> : <div className="panel"><Empty icon={Users} title={items.length ? 'No matching contacts' : 'Your network is empty'}
      description={items.length ? 'Try a different search or relationship filter.' : 'Add a professional connection to track outreach and follow-ups.'}>
      {!items.length && <Button icon={Plus} onClick={add}>Add contact</Button>}
    </Empty></div>}
  </>;
}

export function Referrals({ search, applications, contacts, query, openDraft, updateContact, navigate, busy }) {
  const matches = referralMatches(applications, contacts).filter(({ application, contact }) =>
    matchesSearch({ application: applicationKeys.map(key => application[key]).join(' '), contact: contactKeys.map(key => contact[key]).join(' ') }, query, ['application', 'contact']));
  return <>
    <div className="intro"><div><h1>Referral intelligence</h1><p>Find contacts who work at companies on your application list.</p></div></div>
    <div className="toolbar">{search}</div>
    <Panel title="Referral opportunities" subtitle={matches.length + ' application and contact matches'}>
      {matches.length ? <div className="rows">{matches.map(({ application, contact }) =>
        <article className="data-row referral-row" key={application.id + ':' + contact.id}>
          <Avatar name={contact.name} person /><div className="row-content"><strong>{contact.name} · {application.company}</strong>
            <small>{[contact.designation, application.role].filter(Boolean).join(' · ')}</small></div>
          <Select label={'Referral status for ' + contact.name} options={referralStatuses} value={contact.referralStatus} disabled={busy}
            onChange={event => updateContact(contact, { referralStatus: event.target.value }, 'Referral status updated')} />
          <Button icon={Send} onClick={() => openDraft(application, contact)}>Draft message</Button>
        </article>
      )}</div> : <Empty icon={Handshake} title="No referral matches" description="Add an active application and a contact at the same company to see a match here.">
        <Button onClick={() => navigate('contacts')}>View alumni network</Button>
      </Empty>}
    </Panel>
  </>;
}

export function Draft({ application, contact, onClose, notify }) {
  const [kind, setKind] = useState(contact.referralStatus === 'Requested' ? 'follow-up' : 'request');
  const [sender, setSender] = useState('');
  const [context, setContext] = useState('');
  const [edited, setEdited] = useState(null);
  const [copyStatus, setCopyStatus] = useState('');
  const message = edited ?? referralMessage(application, contact, kind, sender.trim(), context.trim());

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopyStatus('Message copied');
      notify('Message copied');
    } catch {
      setCopyStatus('Clipboard unavailable. Select the message to copy it.');
    }
  }

  return <Modal title="Draft a referral message" description={contact.name + ' · ' + application.company} onClose={onClose}>
    <div className="form-grid draft-form">
      <label>Message template<Select label="Message template" options={[{ value: 'request', label: 'Referral request' }, { value: 'follow-up', label: 'Follow-up' }]} value={kind}
        onChange={event => { setKind(event.target.value); setCopyStatus(''); }} /></label>
      <label>Your name<input value={sender} onChange={event => { setSender(event.target.value); setCopyStatus(''); }} placeholder="Your name" /></label>
      <label className="wide">Personal context<textarea rows={2} value={context} onChange={event => { setContext(event.target.value); setCopyStatus(''); }} placeholder="Mention a shared university, project, or mutual connection" /></label>
      <label className="wide">Editable message<textarea rows={10} value={message} onChange={event => { setEdited(event.target.value); setCopyStatus(''); }} /></label>
    </div>
    {edited !== null && <div className="draft-reset"><Button onClick={() => { setEdited(null); setCopyStatus(''); }}>Regenerate from template</Button></div>}
    <footer className="modal-actions"><span className="copy-status" role="status">{copyStatus}</span><Button onClick={onClose}>Close</Button><Button icon={Copy} variant="primary" onClick={copy}>Copy message</Button></footer>
  </Modal>;
}

export function Followups({ today, search, contacts, completed, query, complete, reschedule, navigate, busy }) {
  const [view, setView] = useState('pending');
  const groups = followupGroups(contacts.filter(item => matchesSearch(item, query, contactKeys)), today);
  const history = completed.filter(item => matchesSearch(item, query, ['name', 'company', 'dueDate', 'completedDate']));
  return <>
    <div className="intro"><div><h1>Follow-ups</h1><p>Keep track of who needs a reply and when.</p></div><Button icon={Users} onClick={() => navigate('contacts')}>Alumni network</Button></div>
    <div className="toolbar">{search}<div className="segmented">
      <Button className={view === 'pending' ? 'selected' : ''} aria-pressed={view === 'pending'} onClick={() => setView('pending')}>Pending</Button>
      <Button className={view === 'completed' ? 'selected' : ''} aria-pressed={view === 'completed'} onClick={() => setView('completed')}>Completed</Button>
    </div></div>
    <div className="stack">{view === 'pending' ? groups.map(([label, items]) =>
      <Panel title={label} subtitle={items.length + (items.length === 1 ? ' follow-up' : ' follow-ups')} key={label}>
        {items.length ? <div className="rows">{items.map(item => <div className="data-row follow-row" key={item.id}>
          <Avatar name={item.name} person /><div className="row-content"><strong>{item.name}</strong><small>{item.company}</small></div>
          <span className={label === 'Overdue' ? 'overdue' : 'muted'}>{formatDate(item.nextFollowUp)}</span>
          <Button icon={CalendarDays} disabled={busy} onClick={() => reschedule(item)}>Reschedule</Button>
          <Button icon={Check} variant="primary" disabled={busy} onClick={() => complete(item)}>Complete</Button>
        </div>)}</div> : <Empty icon={Clock3} title={'No ' + label.toLowerCase() + ' follow-ups'} />}
      </Panel>
    ) : <Panel title="Completed follow-ups" subtitle={history.length + ' recorded'}>
      {history.length ? <div className="rows">{history.map(item => <div className="data-row" key={item.id}>
        <Avatar name={item.name} person /><div className="row-content"><strong>{item.name}</strong><small>{item.company} · Due {formatDate(item.dueDate)}</small></div>
        <span className="muted">Completed {formatDate(item.completedDate)}</span>
      </div>)}</div> : <Empty icon={Check} title="No completed follow-ups" />}
    </Panel>}</div>
  </>;
}
