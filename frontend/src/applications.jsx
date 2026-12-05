import { useState } from 'react';
import { BriefcaseBusiness, Filter, LayoutGrid, List, Pencil, Plus, Trash2 } from 'lucide-react';
import { statuses, colors } from '../../shared/domain.js';
import { Avatar, Button, Empty, External, Select, Status, TableSort, formatDate } from './ui.jsx';

export function matchesSearch(item, query, keys) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const text = keys.map(key => item[key]).join(' ').toLowerCase();
  return terms.every(term => text.includes(term));
}

export const applicationKeys = ['company', 'role', 'location', 'stipend', 'source', 'status', 'notes'];

export function Applications({ search, items, query, add, edit, remove, navigate }) {
  const [stage, setStage] = useState('');
  const [source, setSource] = useState('');
  const [sort, setSort] = useState({ key: 'applicationDate', direction: 'desc' });
  const sourceValues = Array.from(new Set(items.map(item => item.source).filter(Boolean))).sort();
  const filtered = items.filter(item => matchesSearch(item, query, applicationKeys) &&
    (!stage || stage === item.status) && (!source || source === item.source)).toSorted((a, b) => {
    const first = a[sort.key];
    const second = b[sort.key];
    if (!first || !second) return Number(!first) - Number(!second) || b.id - a.id;
    const comparison = sort.key === 'status' ? statuses.indexOf(first) - statuses.indexOf(second) : first.localeCompare(second, undefined, { numeric: true });
    return comparison * (sort.direction === 'asc' ? 1 : -1) || b.id - a.id;
  });

  return <>
    <div className="intro"><div><h1>Applications</h1><p>Manage every internship opportunity from wishlist to decision.</p></div><Button icon={Plus} variant="primary" onClick={add}>New application</Button></div>
    <div className="toolbar"><div className="toolbar-group">{search}<Filter size={16} /><Select label="Filter by status" value={stage} onChange={event => setStage(event.target.value)} options={[{ value: '', label: 'All statuses' }, ...statuses]} />
      <Select label="Filter by source" value={source} onChange={event => setSource(event.target.value)} options={[{ value: '', label: 'All sources' }, ...sourceValues]} /></div>
      <div className="toolbar-group"><span className="muted result-count">{filtered.length} of {items.length}</span><Button icon={LayoutGrid} onClick={() => navigate('board')}>Board view</Button></div>
    </div>
    <div className="panel table-panel">{filtered.length ? <div className="table-scroll"><table>
      <thead><tr>{[['company', 'Company / role'], ['status', 'Status'], ['location', 'Location'], ['applicationDate', 'Applied'], ['deadline', 'Deadline'], ['source', 'Source']].map(([key, label]) =>
        <TableSort key={key} name={key} label={label} sort={sort} onSort={setSort} />)}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>{filtered.map(item => <tr key={item.id}>
        <td><button className="record-link" type="button" onClick={() => edit(item)}><Avatar name={item.company} /><span><strong>{item.company}</strong><small>{item.role}</small></span></button></td>
        <td><Status value={item.status} /> {Boolean(item.completed) && <Status value="Completed" />}</td><td>{item.location || '—'}</td><td>{formatDate(item.applicationDate)}</td><td>{formatDate(item.deadline)}</td><td>{item.source || '—'}</td>
        <td><div className="row-actions"><External url={item.jobUrl} label={'Open job listing for ' + item.company} />
          <Button icon={Pencil} onClick={() => edit(item)} aria-label={'Edit ' + item.company} title="Edit" />
          <Button icon={Trash2} onClick={() => remove(item)} aria-label={'Delete ' + item.company} title="Delete" /></div></td>
      </tr>)}</tbody>
    </table></div> : <Empty icon={BriefcaseBusiness} title={items.length ? 'No matching applications' : 'No applications yet'}
      description={items.length ? 'Try a different search or change the filters.' : 'Add an internship to start tracking its progress.'}>
      {!items.length && <Button icon={Plus} onClick={add}>Add application</Button>}
    </Empty>}</div>
  </>;
}

export function Board({ busy, search, items, query, add, edit, move, navigate }) {
  const [dragging, setDragging] = useState(null);
  const [target, setTarget] = useState(null);
  const filtered = items.filter(item => matchesSearch(item, query, applicationKeys));

  return <>
    <div className="intro"><div><h1>Kanban board</h1><p>Drag applications across stages or choose a stage on a card.</p></div><Button icon={Plus} variant="primary" onClick={() => add()}>New application</Button></div>
    <div className="toolbar"><div className="toolbar-group">{search}<span className="muted">{filtered.length} applications</span></div><Button icon={List} onClick={() => navigate('applications')}>List view</Button></div>
    <div className="board" onDragEnd={() => { setDragging(null); setTarget(null); }}>
      {statuses.map((stage, index) => {
        const cards = filtered.filter(item => item.status === stage);
        return <section className={'column ' + (target === stage ? 'drop-target' : '')} key={stage} style={{ '--stage-color': colors[index] }}
          onDragOver={event => { if (dragging) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setTarget(stage); } }}
          onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setTarget(previous => previous === stage ? null : previous); }}
          onDrop={event => { event.preventDefault(); if (dragging && dragging.status !== stage) move(dragging, stage); setDragging(null); setTarget(null); }}>
          <div className="column-head"><i /><h2>{stage}</h2><span>{cards.length}</span><Button icon={Plus} aria-label={'Add to ' + stage} onClick={() => add(stage)} /></div>
          {cards.map(item => <article className={'board-card ' + (dragging?.id === item.id ? 'dragging' : '')} key={item.id} draggable={!busy}
            onDragStart={event => { event.dataTransfer.setData('text/plain', String(item.id)); event.dataTransfer.effectAllowed = 'move'; setDragging(item); }}>
            <button type="button" className="record-link" onClick={() => edit(item)}><Avatar name={item.company} size="small" /><strong>{item.company}</strong></button>
            <p>{item.role}</p>
            {Boolean(item.completed) && <div className="board-completed"><Status value="Completed" /></div>}
            <Select label={'Move ' + item.company + ' · ' + item.role + ' to stage'} options={statuses} value={item.status} disabled={busy} onChange={event => move(item, event.target.value)} />
          </article>)}
          {!cards.length && <div className="column-empty">No applications</div>}
        </section>;
      })}
    </div>
  </>;
}
