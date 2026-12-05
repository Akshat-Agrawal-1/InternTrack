import { lazy, Suspense } from 'react';
import { Activity, BriefcaseBusiness, CalendarDays, CircleCheck, Clock3, Download, FlaskConical, Handshake, Plus, Radio, XCircle } from 'lucide-react';
import { isActiveOpportunity } from '../../shared/priority.js';
import { Avatar, Button, Empty, Panel, relativeDate } from './ui.jsx';

const ActivityChart = lazy(() => import('./charts.jsx').then(module => ({ default: module.ActivityChart })));
const BreakdownChart = lazy(() => import('./charts.jsx').then(module => ({ default: module.BreakdownChart })));
const DistributionChart = lazy(() => import('./charts.jsx').then(module => ({ default: module.DistributionChart })));

function ChartLoading() {
  return <div className="panel chart-empty"><Empty title="Loading chart…" /></div>;
}

function Metric({ label, value, icon: Icon, tone, detail }) {
  return <div className="metric"><div className="metric-top"><span>{label}</span><span className={'metric-icon ' + tone}><Icon size={17} strokeWidth={1.8} /></span></div>
    <strong>{value}</strong><small>{detail}</small>
  </div>;
}

export function Dashboard({ today, stats, workspace, navigate, addApplication, loadDemo, hasDemo, busy, recommendedActions }) {
  const deadlines = workspace.applications.filter(item => item.deadline >= today && isActiveOpportunity(item))
    .map(item => ({ key: 'app' + item.id, date: item.deadline, name: item.company, description: item.role + ' deadline', page: 'applications' }));
  const followups = workspace.contacts.filter(item => item.nextFollowUp)
    .map(item => ({ key: 'contact' + item.id, date: item.nextFollowUp, name: item.name, description: 'Follow-up · ' + item.company, page: 'followups' }));
  const agenda = [...deadlines, ...followups].sort((a, b) =>
    Number(a.date < today) - Number(b.date < today) || a.date.localeCompare(b.date)).slice(0, 4);
  return <>
    <div className="intro"><div><h1>Overview</h1><p>Track your applications, connections, and next steps.</p></div><Button icon={Plus} variant="primary" onClick={addApplication}>New application</Button></div>
    <div className="metric-grid">
      <Metric label="Applications" value={stats.total} icon={BriefcaseBusiness} tone="purple" detail={stats.submitted + ' submitted'} />
      <Metric label="Interviews" value={stats.interviews} icon={CalendarDays} tone="blue" detail="Reached interview stage" />
      <Metric label="Offers" value={stats.offers} icon={CircleCheck} tone="green" detail="Offers received" />
      <Metric label="Rejections" value={stats.rejected} icon={XCircle} tone="pink" detail="Applications closed" />
      <Metric label="Response rate" value={stats.responseRate + '%'} icon={Radio} tone="purple" detail="Of submitted applications" />
    </div>
    {recommendedActions}
    <div className="dashboard-grid">
      <Suspense fallback={<ChartLoading />}><ActivityChart weeks={stats.weeks} /></Suspense>
      <Suspense fallback={<ChartLoading />}><DistributionChart distribution={stats.distribution} total={stats.total} /></Suspense>
      <Panel title="Coming up" subtitle="Follow-ups and application deadlines" action={<Button variant="plain" onClick={() => navigate('followups')}>View follow-ups</Button>}>
        {agenda.length ? <div className="rows">{agenda.map(item =>
          <button className="data-row row-button" key={item.key} type="button" onClick={() => navigate(item.page)}>
            <Avatar name={item.name} size="small" /><span className="row-content"><strong>{item.name}</strong><small>{item.description}</small></span>
            <span className={item.date < today ? 'overdue' : 'muted'}>{relativeDate(item.date, today)}</span>
          </button>
        )}</div> : <Empty icon={Clock3} title="Nothing due yet" description="Scheduled follow-ups and deadlines will appear here." />}
      </Panel>
      <Panel title="Recent activity" subtitle="Latest changes in your workspace">
        {workspace.activity.length ? <div className="rows">{workspace.activity.slice(0, 4).map(entry =>
          <div className="data-row" key={entry.id}><span className="row-icon">{entry.entity === 'contacts' ? <Handshake size={15} /> : <Activity size={15} />}</span>
            <span className="row-content"><strong>{entry.message}</strong><small>{new Date(entry.createdAt.replace(' ', 'T') + 'Z').toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</small></span>
          </div>
        )}</div> : <Empty icon={Activity} title="No activity yet" description="Application and networking updates will appear here." />}
      </Panel>
    </div>
    {!hasDemo && !stats.total && !workspace.contacts.length && <aside className="demo-banner"><span className="row-icon"><FlaskConical size={17} /></span><div><strong>Explore a sample workspace</strong><p>Load fictional applications and contacts to try the workflow.</p></div><Button icon={FlaskConical} disabled={busy} onClick={loadDemo}>Load demo data</Button></aside>}
  </>;
}

export function Analytics({ stats }) {
  return <>
    <div className="intro"><div><h1>Analytics</h1><p>See how applications progress and which sources you use.</p></div>
      <a className="button primary" href="/api/applications/export" download><Download size={16} />Export CSV</a>
    </div>
    <div className="metric-grid analytics-metrics">
      <Metric label="Submitted" value={stats.submitted} icon={BriefcaseBusiness} tone="purple" detail="Across all application sources" />
      <Metric label="Interview conversion" value={stats.interviewRate + '%'} icon={CalendarDays} tone="blue" detail={stats.interviews + ' reached interview stage'} />
      <Metric label="Offer conversion" value={stats.offerRate + '%'} icon={CircleCheck} tone="green" detail={stats.offers + ' converted to offers'} />
    </div>
    <div className="dashboard-grid analytics-grid">
      <Suspense fallback={<ChartLoading />}><BreakdownChart title="Application funnel" subtitle="Applications that reached each stage" data={stats.funnel} color="#a18bff" /></Suspense>
      <Suspense fallback={<ChartLoading />}><BreakdownChart title="Application sources" subtitle="Submitted applications by source" data={stats.sources} color="#67baff" /></Suspense>
      <Suspense fallback={<ChartLoading />}><ActivityChart title="Weekly application trends" weeks={stats.weeks} /></Suspense>
      <Suspense fallback={<ChartLoading />}><DistributionChart distribution={stats.distribution} total={stats.total} /></Suspense>
    </div>
  </>;
}
