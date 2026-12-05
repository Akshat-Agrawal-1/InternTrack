import { useEffect, useId, useRef } from 'react';
import { ArrowDown, Check, ChevronDown, ExternalLink, X } from 'lucide-react';
import { colors, dateKey, statuses } from '../../shared/domain.js';

export function Button({ icon: Icon, children, variant = '', className = '', ...props }) {
  return <button type="button" className={['button', variant, children ? '' : 'icon-button', className].filter(Boolean).join(' ')} {...props}>
    {Icon && <Icon size={16} strokeWidth={1.8} />}{children}
  </button>;
}

export function Select({ label, options, className = '', ...props }) {
  return <span className={'select-wrap ' + className}>
    <select aria-label={label} {...props}>{options.map(option => {
      const item = typeof option === 'string' ? { value: option, label: option } : option;
      return <option key={item.value} value={item.value}>{item.label}</option>;
    })}</select>
    <ChevronDown size={14} aria-hidden="true" />
  </span>;
}

export function Empty({ icon: Icon, title, description, children }) {
  return <div className="empty">
    {Icon && <span className="empty-icon"><Icon size={19} /></span>}
    <strong>{title}</strong>{description && <p>{description}</p>}{children}
  </div>;
}

export function Panel({ title, subtitle, action, children, className = '' }) {
  return <section className={'panel ' + className}>
    <header className="panel-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</header>
    {children}
  </section>;
}

export function Status({ value }) {
  const color = colors[statuses.indexOf(value)];
  return <span className="status" style={{ '--status-color': color || '#9b9ab0' }}><i />{value}</span>;
}

export function Avatar({ name, person = false, size = '' }) {
  const tones = ['#a898ff', '#79bdf7', '#e69aba', '#67d8b9', '#f3b27e'];
  const tone = tones[Array.from(name).reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % tones.length];
  const initials = name.trim().split(/\s+/).slice(0, person ? 2 : 1).map(word => word[0]).join('').toUpperCase();
  return <span aria-hidden="true" className={'avatar ' + size} style={{ '--avatar-color': tone }}>{initials}</span>;
}

export function formatDate(value, options) {
  if (!value) return '—';
  const date = new Date(value + 'T00:00:00');
  return date.toLocaleDateString(undefined, options ?? { month: 'short', day: 'numeric', year: 'numeric' });
}

export function relativeDate(value, today = dateKey()) {
  return value === today ? 'Today' : formatDate(value, { month: 'short', day: 'numeric' });
}

export function External({ url, label }) {
  return url && <a className="button icon-button" href={url} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}>
    <ExternalLink size={15} />
  </a>;
}

export function Modal({ title, description, onClose, children }) {
  const ref = useRef(null);
  const heading = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  return <dialog ref={ref} className="modal" aria-labelledby={heading} onCancel={event => { event.preventDefault(); onClose(); }}>
    <header className="modal-heading">
      <div><h2 id={heading}>{title}</h2>{description && <p>{description}</p>}</div>
      <Button icon={X} onClick={onClose} aria-label="Close dialog" />
    </header>
    {children}
  </dialog>;
}

export function TableSort({ label, name, sort, onSort }) {
  const active = sort.key === name;
  return <th scope="col" aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
    <button type="button" className="sort-button" onClick={() => onSort({
      key: name, direction: active && sort.direction === 'asc' ? 'desc' : 'asc'
    })}>{label}{active && <ArrowDown size={13} className={sort.direction === 'asc' ? 'ascending' : ''} />}</button>
  </th>;
}

export function Toast({ message, error, close }) {
  if (!message) return null;
  return <div className={'toast ' + (error ? 'toast-error' : '')} role={error ? 'alert' : 'status'}>
    {error ? <X size={17} /> : <Check size={17} />}
    <span>{message}</span>
    <Button icon={X} aria-label="Dismiss notification" onClick={close} />
  </div>;
}
