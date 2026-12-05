import { useState } from 'react';
import { CalendarDays, ChevronDown, ListOrdered, Pencil, Settings2, Target, Users } from 'lucide-react';
import { defaultPriorityWeights, dueExplanation, priorityFactors } from '../../shared/priority.js';
import { Avatar, Button, Empty, Modal, Panel, Status, formatDate } from './ui.jsx';

const points = value => value.toLocaleString(undefined, { maximumFractionDigits: 1 });

function Score({ score }) {
  return <span className="priority-score" aria-label={score + ' out of 100'}><strong>{score}</strong><small>/100</small></span>;
}

function priorityReason(entry) {
  const leading = entry.factors.filter(factor => factor.points > 0).sort((a, b) => b.points - a.points).slice(0, 2);
  return leading.length ? leading.map(factor => factor.label + ' (' + points(factor.points) + ' pts)').join(' · ')
    : 'No factors currently contribute points';
}

export function RecommendedActions({ recommendations, navigate, editApplication, editContact }) {
  const { ranked, followups, deadlines } = recommendations;
  return <Panel title="Recommended Next Actions" className="next-actions"
    action={<Button icon={ListOrdered} variant="plain" onClick={() => navigate('priorities')}>View rankings</Button>}>
    {!ranked.length ? <Empty icon={Target} title="No active opportunities" description="Active applications will appear here with their next actions." /> :
      <div className="recommendation-grid">
        <section>
          <h3><Target size={16} /> Prioritize internships</h3>
          {ranked.slice(0, 3).map(entry => <button type="button" className="data-row row-button" key={entry.application.id}
            onClick={() => editApplication(entry.application)}>
            <span className="row-content"><strong>{entry.application.company} · {entry.application.role}</strong><small>{priorityReason(entry)}</small></span>
            <Score score={entry.score} />
          </button>)}
        </section>
        <section>
          <h3><Users size={16} /> Follow up with contacts</h3>
          {followups.length ? followups.slice(0, 3).map(({ contact, days, opportunity }) =>
            <button type="button" className="data-row row-button" key={contact.id} onClick={() => editContact(contact)}>
              <span className="row-content"><strong>{contact.name} · {contact.company}</strong><small>{opportunity.application.role}</small></span>
              <span className={days < 0 ? 'overdue' : 'muted'}>{dueExplanation(days)}</span>
            </button>) : <p className="recommendation-empty">No follow-ups due within 7 days for active opportunities.</p>}
        </section>
        <section>
          <h3><CalendarDays size={16} /> Approaching deadlines</h3>
          {deadlines.length ? deadlines.slice(0, 3).map(({ application, daysToDeadline }) =>
            <button type="button" className="data-row row-button" key={application.id} onClick={() => editApplication(application)}>
              <span className="row-content"><strong>{application.company} · {application.role}</strong>
                <small>{formatDate(application.deadline)}</small></span>
              <span className="muted">{dueExplanation(daysToDeadline)}</span>
            </button>) : <p className="recommendation-empty">No active deadlines in the next 7 days.</p>}
        </section>
      </div>}
  </Panel>;
}

export function RankedPriorities({ entries, search, edit, configure, navigate, hasActive }) {
  return <>
    <div className="intro"><div><h1>Opportunity priorities</h1><p>Active applications ranked by score. Expand an application to see the calculation.</p></div>
      <Button icon={Settings2} onClick={configure}>Configure weights</Button>
    </div>
    <div className="toolbar">{search}<span className="muted">{entries.length} ranked</span></div>
    <div className="panel">
      {entries.length ? <ol className="priority-list">{entries.map(entry => {
        const { application, score, factors } = entry;
        return <li key={application.id}><details>
          <summary>
            <Avatar name={application.company} size="small" />
            <span className="row-content"><strong>{application.company} · {application.role}</strong><small>{priorityReason(entry)}</small></span>
            <Status value={application.status} /><span className="priority-row-end"><Score score={score} /><ChevronDown size={15} aria-hidden="true" /></span>
          </summary>
          <div className="priority-details">
            <p>Points are shown to one decimal. The score is the sum of the unrounded points, rounded to a whole number.</p>
            <dl>{factors.map(factor => <div key={factor.key}>
              <dt>{factor.label}<small>{factor.detail}</small></dt>
              <dd>{points(factor.points)} / {points(factor.maxPoints)} pts</dd>
            </div>)}</dl>
            <Button icon={Pencil} onClick={() => edit(application)}>Edit application</Button>
          </div>
        </details></li>;
      })}</ol> : <Empty icon={Target} title={hasActive ? 'No matching opportunities' : 'No active opportunities'}
        description={hasActive ? 'Try a different company, role, or stage.' : 'Applications with an offer, a rejection, or a completed flag stay out of the rankings.'}>
        {!hasActive && <Button onClick={() => navigate('applications')}>View applications</Button>}
      </Empty>}
    </div>
  </>;
}

export function PrioritySettings({ weights, onSave, onClose, busy, error }) {
  const [values, setValues] = useState(weights);
  const total = Object.values(values).reduce((sum, value) => sum + Number(value), 0);
  return <Modal title="Priority weights" description="Set relative weights from 0 to 100. A weight of 0 disables that factor." onClose={onClose}>
    <form onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      onSave(Object.fromEntries(priorityFactors.map(({ key }) => [key, Number(data.get(key))])));
    }}>
      <div className="form-grid">
        {priorityFactors.map(({ key, label }) => <label key={key}>{label}
          <input type="number" name={key} min={0} max={100} step={1} required value={values[key]}
            onChange={event => setValues(previous => ({ ...previous, [key]: event.target.value }))} />
        </label>)}
        <p className="wide">Weights are scaled to 100 points. At least one weight must be greater than zero.</p>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <footer className="modal-actions priority-settings-actions">
        <Button className="restore-priority" onClick={() => setValues(defaultPriorityWeights)}>Restore defaults</Button>
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={busy || total === 0}>Save weights</Button>
      </footer>
    </form>
  </Modal>;
}
