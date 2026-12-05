import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Panel } from './ui.jsx';

const axis = { fill: '#9295ad', fontSize: 12 };
const tooltip = { contentStyle: { background: '#222332', border: '1px solid #353649', borderRadius: 8, color: '#eee' }, itemStyle: { color: '#c9bcff' } };

export function ActivityChart({ weeks, title = 'Application activity' }) {
  return <Panel title={title} subtitle="Applications submitted per week" className="chart-panel">
    <div className="line-chart" role="img" aria-label={weeks.map(week => week.label + ': ' + week.count).join(', ')}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <LineChart data={weeks} margin={{ right: 15, left: 0, top: 12, bottom: 4 }}>
          <CartesianGrid vertical={false} stroke="#282938" strokeDasharray="4 5" />
          <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} tickMargin={12} minTickGap={16} />
          <YAxis tick={axis} domain={[0, value => Math.max(4, value + 1)]} allowDecimals={false} axisLine={false} tickLine={false} width={29} />
          <Tooltip {...tooltip} />
          <Line type="monotone" dataKey="count" name="Applications" stroke="#a28aff" strokeWidth={2.5} dot={{ r: 3.5, fill: '#a28aff', strokeWidth: 0 }} activeDot={{ r: 6 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  </Panel>;
}

export function DistributionChart({ distribution, total }) {
  const series = total ? distribution.filter(item => item.count) : [{ name: 'No applications', count: 1, color: '#2a2b3b' }];
  return <Panel title="Status breakdown" subtitle="Current stage across all applications" className="chart-panel">
    <div className="distribution">
      <div className="donut">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart><Pie data={series} dataKey="count" innerRadius="72%" outerRadius="96%" paddingAngle={series.length > 1 ? 4 : 0} stroke="none">
            {series.map(item => <Cell key={item.name} fill={item.color} />)}
          </Pie>{total > 0 && <Tooltip {...tooltip} />}</PieChart>
        </ResponsiveContainer>
        <div className="donut-label"><b>{total}</b><span>Tracked</span></div>
      </div>
      <ul className="chart-legend">{distribution.map(item =>
        <li key={item.name}><i style={{ background: item.color }} /><span>{item.name}</span><b>{item.count}</b></li>
      )}</ul>
    </div>
  </Panel>;
}

export function BreakdownChart({ title, subtitle, data, color }) {
  return <Panel title={title} subtitle={subtitle} className="chart-panel">
    {data.length ? <div className="line-chart" role="img" aria-label={data.map(item => item.name + ': ' + item.count).join(', ')}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}><BarChart data={data} layout="vertical" margin={{ left: 8, right: 14, top: 8, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke="#282938" strokeDasharray="4 5" />
        <XAxis type="number" allowDecimals={false} tick={axis} axisLine={false} tickLine={false} domain={[0, value => Math.max(4, value)]} />
        <YAxis type="category" dataKey="name" tick={axis} axisLine={false} tickLine={false} width={90} />
        <Tooltip {...tooltip} cursor={{ fill: '#242435' }} />
        <Bar dataKey="count" name="Applications" fill={color} radius={[0, 5, 5, 0]} maxBarSize={18} />
      </BarChart></ResponsiveContainer>
    </div> : <div className="empty chart-empty">Source data appears after you track a submitted application.</div>}
  </Panel>;
}
