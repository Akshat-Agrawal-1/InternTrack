import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BarChart3, BriefcaseBusiness, CalendarClock, CircleAlert, FlaskConical, Handshake, LayoutDashboard, ListOrdered, Menu, PanelLeftClose, PanelLeftOpen, Search, SquareKanban, Users, X } from 'lucide-react';
import { api } from './api.js';
import { Applications, Board, applicationKeys, matchesSearch } from './applications.jsx';
import { Analytics, Dashboard } from './dashboard.jsx';
import { Confirm, RecordForm, Reschedule } from './forms.jsx';
import { Contacts, Draft, Followups, Referrals, contactKeys } from './network.jsx';
import { PrioritySettings, RankedPriorities, RecommendedActions } from './priorities.jsx';
import { evaluatePriorities } from '../../shared/priority.js';
import { Avatar, Button, Empty, Modal, Toast } from './ui.jsx';
import { dateKey, statistics } from '../../shared/domain.js';
import './styles.css';

const pages = [
  ['dashboard', 'Overview', LayoutDashboard], ['applications', 'Applications', BriefcaseBusiness],
  ['board', 'Kanban board', SquareKanban], ['priorities', 'Priorities', ListOrdered], ['contacts', 'Alumni network', Users],
  ['referrals', 'Referrals', Handshake], ['followups', 'Follow-ups', CalendarClock], ['analytics', 'Analytics', BarChart3]
];
const getPage = () => pages.some(([key]) => key === location.hash.slice(1)) ? location.hash.slice(1) : 'dashboard';

function WorkspaceSearch({ workspace, open, close }) {
  const [query, setQuery] = useState('');
  const groups = [
    ['Applications', 'applications', workspace.applications, applicationKeys],
    ['Contacts', 'contacts', workspace.contacts, contactKeys]
  ];
  const results = query.trim() ? groups.map(([label, type, items, keys]) =>
    [label, type, items.filter(item => matchesSearch(item, query, keys)).slice(0, 8)]) : [];
  return <Modal title="Search workspace" onClose={close}>
    <div className="global-search-content">
      <label className="search-field"><Search size={17} /><input autoFocus value={query} onChange={event => setQuery(event.target.value)}
        placeholder="Search companies, roles, and contacts…" aria-label="Search workspace" /></label>
      {results.some(([, , items]) => items.length) ? results.map(([label, type, items]) => items.length > 0 && <section key={type} className="search-group">
        <h3>{label}</h3>{items.map(item =>
          <button type="button" className="data-row row-button" key={item.id} onClick={() => open(type, item)}>
            <Avatar name={item.name || item.company} person={Boolean(item.name)} size="small" /><span className="row-content"><strong>{item.name || item.company}</strong><small>{item.role || item.company}</small></span>
          </button>)}</section>) : <Empty icon={Search} title={query.trim() ? 'No matches found' : 'Search your records'} />}
    </div>
  </Modal>;
}

function App() {
  const [page, setPage] = useState(getPage);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('interntrack-sidebar') === 'collapsed');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [workspace, setWorkspace] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [day, setDay] = useState(() => new Date());
  const [modal, setModal] = useState(null);
  const [formError, setFormError] = useState('');
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const stats = useMemo(() => statistics(workspace?.applications || [], day), [workspace, day]);
  const today = dateKey(day);
  const recommendations = useMemo(() => workspace && evaluatePriorities(
    workspace.applications, workspace.contacts, workspace.priorityWeights, today
  ), [workspace, today]);

  useEffect(() => {
    function updateDay() {
      const now = new Date();
      setDay(previous => dateKey(now) === dateKey(previous) ? previous : now);
    }
    const timer = setInterval(updateDay, 30000);
    document.addEventListener('visibilitychange', updateDay);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', updateDay);
    };
  }, []);

  async function refresh() {
    setWorkspace(await api('/workspace'));
    setLoadError('');
  }

  async function retry() {
    setLoading(true);
    try {
      await refresh();
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    retry();
  }, []);

  useEffect(() => {
    function onHashChange() { setPage(getPage()); setQuery(''); setMobileOpen(false); }
    function onKeyDown(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setModal(previous => previous?.kind === 'search' ? null : previous ?? { kind: 'search' });
      }
    }
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  function navigate(next) {
    if (page !== next) window.scrollTo(0, 0);
    location.hash = next;
    setPage(next);
    setQuery('');
    setMobileOpen(false);
  }

  function notify(message, error = false) { setToast({ message, error }); }
  function open(next) { setFormError(''); setModal(next); }
  function close() { if (!busyRef.current) setModal(null); }

  async function mutate(path, method, body, message, dialog = false) {
    if (busyRef.current || loading) return;
    if (loadError) {
      const message = 'Refresh your workspace before making another change.';
      if (dialog) setFormError(message);
      else notify(message, true);
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setFormError('');
    try {
      await api(path, { method, body });
      if (dialog) setModal(null);
      try {
        await refresh();
        notify(message);
      } catch (error) {
        setLoadError(error.message);
        notify(message + '. Refresh the workspace to see the change.', true);
      }
    } catch (error) {
      if (error.status === 0 || error.status >= 500) {
        setLoadError('The last change could not be confirmed. Refresh to check whether it was saved.');
        if (dialog) setModal(null);
      }
      if (error.status === 404 || error.status === 409) {
        try { await refresh(); } catch (refreshError) { setLoadError(refreshError.message); }
      }
      if (dialog) setFormError(error.message);
      else notify(error.message, true);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function record(type, item, preset) { open({ kind: 'record', type, item, preset }); }
  function remove(type, item) { open({ kind: 'remove', type, item }); }
  function updateContact(item, changes, message) { return mutate('/contacts/' + item.id, 'PATCH', changes, message); }
  const addApplication = preset => record('applications', null, typeof preset === 'string' ? preset : undefined);
  const loadDemo = () => mutate('/demo', 'POST', {}, 'Demo workspace loaded');
  const hasDemo = workspace?.hasDemo;
  const currentLabel = pages.find(([key]) => key === page)[1];
  const chartDate = day.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

  const pageSearch = <div role="search" className="search-field page-search"><Search size={16} />
    <input value={query} onChange={event => setQuery(event.target.value)}
      aria-label={'Search ' + currentLabel.toLowerCase()} placeholder={'Search ' + currentLabel.toLowerCase() + '…'} />
    {query && <Button icon={X} aria-label="Clear search" onClick={() => setQuery('')} />}
  </div>;

  const views = workspace && {
    dashboard: <Dashboard today={today} stats={stats} workspace={workspace} navigate={navigate} addApplication={addApplication} loadDemo={loadDemo} hasDemo={hasDemo} busy={busy}
      recommendedActions={<RecommendedActions recommendations={recommendations} navigate={navigate}
        editApplication={item => record('applications', item)} editContact={item => record('contacts', item)} />} />,
    applications: <Applications search={pageSearch} items={workspace.applications} query={query} add={addApplication} edit={item => record('applications', item)} remove={item => remove('applications', item)} navigate={navigate} />,
    board: <Board busy={busy} search={pageSearch} items={workspace.applications} query={query} add={addApplication} edit={item => record('applications', item)} navigate={navigate}
      move={(item, status) => mutate('/applications/' + item.id, 'PATCH',
        { status, ...(!item.applicationDate && item.status === 'Wishlist' && status !== 'Wishlist' ? { applicationDate: dateKey() } : {}) }, 'Moved to ' + status)} />,
    priorities: <RankedPriorities search={pageSearch} navigate={navigate} hasActive={Boolean(recommendations.ranked.length)}
      entries={recommendations.ranked.filter(({ application }) => matchesSearch(application, query, applicationKeys))}
      configure={() => open({ kind: 'priority-settings' })} edit={item => record('applications', item)} />,
    contacts: <Contacts search={pageSearch} items={workspace.contacts} query={query} add={() => record('contacts')} edit={item => record('contacts', item)} remove={item => remove('contacts', item)} />,
    referrals: <Referrals search={pageSearch} applications={workspace.applications} contacts={workspace.contacts} query={query} navigate={navigate} busy={busy}
      openDraft={(application, contact) => open({ kind: 'draft', application, contact })} updateContact={updateContact} />,
    followups: <Followups today={today} search={pageSearch} contacts={workspace.contacts} completed={workspace.completedFollowups} query={query} navigate={navigate} busy={busy}
      complete={item => mutate('/contacts/' + item.id + '/followups/complete', 'POST', { dueDate: item.nextFollowUp, completedDate: dateKey() }, 'Follow-up completed')}
      reschedule={item => open({ kind: 'reschedule', item })} />,
    analytics: <Analytics stats={stats} />
  };

  return <div className={'app-shell ' + (collapsed ? 'collapsed' : '')}>
    <a className="skip-link" href="#main-content" onClick={event => { event.preventDefault(); document.getElementById('main-content').focus(); }}>Skip to content</a>
    {mobileOpen && <button type="button" className="mobile-scrim" onClick={() => setMobileOpen(false)} aria-label="Close navigation" />}
    <aside className={'sidebar ' + (mobileOpen ? 'mobile-open' : '')}>
      <a className="brand" href="#dashboard" onClick={event => { event.preventDefault(); navigate('dashboard'); }} aria-label="InternTrack overview">
        <span className="brand-icon"><BriefcaseBusiness size={19} strokeWidth={2} /></span><span className="sidebar-text">InternTrack</span>
      </a>
      <div className="nav-caption sidebar-text">Workspace</div>
      <nav aria-label="Workspace">{pages.map(([key, text, Icon]) =>
        <a key={key} href={'#' + key} aria-current={page === key ? 'page' : undefined} aria-label={text} title={collapsed ? text : undefined}
          onClick={event => { event.preventDefault(); navigate(key); }}><Icon size={18} strokeWidth={1.75} /><span className="sidebar-text">{text}</span></a>
      )}</nav>
      <div className="sidebar-footer">
        {workspace && <Button variant="sidebar-button" icon={FlaskConical} aria-label={hasDemo ? 'Clear demo data' : 'Load demo data'} title={hasDemo ? 'Clear demo data' : 'Load demo data'} disabled={busy}
          onClick={hasDemo ? () => { setMobileOpen(false); open({ kind: 'clear' }); } : loadDemo}><span className="sidebar-text">{hasDemo ? 'Clear demo data' : 'Load demo data'}</span></Button>}
        <div className="workspace-label"><span className="workspace-dot" /><span className="sidebar-text">Local workspace</span></div>
      </div>
    </aside>
    <div className="main-shell">
      <header className="topbar"><div className="breadcrumbs">
        <Button className="desktop-toggle" icon={collapsed ? PanelLeftOpen : PanelLeftClose} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed} onClick={() => { localStorage.setItem('interntrack-sidebar', collapsed ? 'expanded' : 'collapsed'); setCollapsed(!collapsed); }} />
        <Button className="mobile-toggle" icon={mobileOpen ? X : Menu} aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)} />
        <span className="breadcrumb-prefix">Workspace</span><span className="breadcrumb-separator">/</span><strong>{currentLabel}</strong>
      </div><div className="top-actions">
        <Button icon={Search} className="search-trigger" aria-label="Search workspace" disabled={!workspace}
          onClick={() => open({ kind: 'search' })}><span>Search</span><kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}</kbd></Button>
        <span className="top-date">{chartDate}</span>
      </div></header>
      <main id="main-content" tabIndex={-1}>
        {loadError && <div className="panel workspace-error">
          <div role="alert"><CircleAlert size={20} /><div><strong>{workspace ? 'Workspace may be out of date' : 'Workspace unavailable'}</strong><p>{loadError}</p></div></div>
          <Button disabled={loading} onClick={retry}>{loading ? 'Refreshing…' : 'Retry'}</Button>
        </div>}
        {!workspace && !loadError && <div className="panel" role="status"><Empty title="Loading workspace…" /></div>}
        {workspace && views[page]}
      </main>
    </div>
    {modal?.kind === 'search' && workspace && <WorkspaceSearch workspace={workspace} close={close} open={record} />}
    {modal?.kind === 'record' && <RecordForm key={modal.type + ':' + (modal.item?.id || 'new')} {...modal} onClose={close} busy={busy} error={formError}
      onSave={values => mutate('/' + modal.type + (modal.item ? '/' + modal.item.id : ''), modal.item ? 'PATCH' : 'POST', values, modal.item ? 'Changes saved' : 'Record added', true)} />}
    {modal?.kind === 'remove' && <Confirm title={'Delete ' + (modal.type === 'applications' ? 'application' : 'contact') + '?'}
      description={modal.type === 'applications' ? modal.item.company + ' · ' + modal.item.role : modal.item.name + ' and their follow-up history will be removed.'}
      action="Delete" onClose={close} busy={busy} error={formError}
      onConfirm={() => mutate('/' + modal.type + '/' + modal.item.id, 'DELETE', {}, 'Record deleted', true)} />}
    {modal?.kind === 'clear' && <Confirm title="Clear demo data?" description="Remove the fictional applications, contacts, and their activity."
      action="Clear demo data" onClose={close} busy={busy} error={formError}
      onConfirm={() => mutate('/demo', 'DELETE', {}, 'Demo data cleared', true)} />}
    {modal?.kind === 'priority-settings' && <PrioritySettings weights={workspace.priorityWeights} busy={busy} error={formError}
      onClose={close} onSave={weights => mutate('/priority-weights', 'PUT', weights, 'Priority weights saved', true)} />}
    {modal?.kind === 'draft' && <Draft {...modal} onClose={close} notify={notify} />}
    {modal?.kind === 'reschedule' && <Reschedule {...modal} onClose={close} busy={busy} error={formError}
      onSave={date => mutate('/contacts/' + modal.item.id, 'PATCH', { nextFollowUp: date }, 'Follow-up rescheduled', true)} />}
    <Toast {...toast} close={() => setToast(null)} />
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);
