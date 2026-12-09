import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  className,
  variant = 'primary',
  size = 'md',
  type = 'button',
  ...props
}: ButtonProps) {
  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary:
      'bg-gradient-to-r from-[#0d4a2b] via-[#156d3f] to-[#0f766e] text-white hover:from-[#093920] hover:via-[#115933] hover:to-[#0d625c] border border-emerald-700/80 shadow-[0_4px_14px_rgba(16,99,56,0.22)]',
    secondary: 'bg-gradient-to-r from-slate-900 to-slate-800 text-white hover:from-slate-800 hover:to-slate-700 border border-slate-900',
    outline: 'bg-white/75 backdrop-blur-sm text-slate-800 hover:bg-white border border-slate-300/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)]',
    ghost: 'bg-transparent text-slate-700 hover:bg-emerald-950/[0.05] border border-transparent',
    danger: 'bg-gradient-to-r from-red-600 to-rose-600 text-white hover:from-red-700 hover:to-rose-700 border border-red-600',
  };
  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'h-8 px-3 text-xs font-medium',
    md: 'h-9 px-4 text-sm font-medium',
    lg: 'h-10 px-5 text-sm font-semibold',
  };
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-md whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-50 disabled:pointer-events-none cursor-pointer',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
}

export function Panel({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        'bg-white/74 backdrop-blur-xl border border-white/90 ring-1 ring-emerald-950/[0.06] rounded-xl shadow-[0_8px_28px_rgba(11,48,30,0.045),inset_0_1px_0_rgba(255,255,255,0.9)]',
        className
      )}
    >
      {children}
    </section>
  );
}

export function PanelHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap sm:flex-nowrap items-start justify-between gap-3 px-5 py-4 border-b border-slate-100', className)}>
      <div className="min-w-0 flex-1">
        <h2 className="text-base font-semibold text-slate-900 tracking-tight">{title}</h2>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
    </div>
  );
}

export function KpiMetric({
  label,
  value,
  note,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  note?: string;
  tone?: 'neutral' | 'positive' | 'warning' | 'danger';
}) {
  const toneClass =
    tone === 'positive'
      ? 'text-emerald-700'
      : tone === 'warning'
        ? 'text-amber-700'
        : tone === 'danger'
          ? 'text-red-700'
          : 'text-slate-900';

  return (
    <div className="bg-gradient-to-br from-white/88 via-white/76 to-emerald-50/40 backdrop-blur-lg border border-white/95 ring-1 ring-emerald-950/[0.06] rounded-xl p-4 shadow-[0_6px_22px_rgba(11,48,30,0.045),inset_0_1px_0_rgba(255,255,255,0.95)] hover:shadow-[0_12px_28px_rgba(11,48,30,0.08)] transition-shadow">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={cn('text-2xl font-bold tracking-tight mt-1.5 font-mono tabular-nums', toneClass)}>
        {value}
      </div>
      {note && <div className="text-xs text-slate-500 mt-1.5 leading-snug">{note}</div>}
    </div>
  );
}

/**
 * Clean unboxed semantic text status (zero pill enclosures per design constitution).
 */
export function StatusText({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info';
}) {
  const styles: Record<string, string> = {
    neutral: 'text-slate-600',
    success: 'text-emerald-700 font-medium',
    warning: 'text-amber-700 font-medium',
    danger: 'text-red-700 font-semibold',
    info: 'text-blue-700 font-medium',
  };
  return <span className={cn('text-xs whitespace-nowrap', styles[tone])}>{label}</span>;
}

export function RecordOriginText({ isDemo }: { isDemo: boolean }) {
  return (
    <span className={cn('text-xs font-mono', isDemo ? 'text-slate-400' : 'text-emerald-700 font-medium')}>
      {isDemo ? 'Demo' : 'Live'}
    </span>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15',
        className
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15',
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15',
        className
      )}
      {...props}
    />
  );
}

export function FieldLabel({
  htmlFor,
  children,
}: {
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <label htmlFor={htmlFor} className="block text-xs font-medium text-slate-700 mb-1">
      {children}
    </label>
  );
}

export function InlineBanner({
  tone = 'info',
  message,
  onClose,
}: {
  tone?: 'info' | 'success' | 'error';
  message: string;
  onClose?: () => void;
}) {
  const styles =
    tone === 'error'
      ? 'bg-red-50 border-red-200 text-red-900'
      : tone === 'success'
        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
        : 'bg-slate-100 border-slate-200 text-slate-800';
  const Icon = tone === 'error' ? AlertCircle : tone === 'success' ? CheckCircle2 : Info;

  return (
    <div role="status" className={cn('flex items-start justify-between gap-3 px-4 py-3 rounded-lg border text-sm', styles)}>
      <div className="flex items-start gap-2.5">
        <Icon className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss message"
          className="text-current/70 hover:text-current p-0.5 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="px-6 py-12 text-center">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-emerald-950/35 backdrop-blur-sm p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="bg-white/90 backdrop-blur-2xl border border-white/95 ring-1 ring-emerald-950/10 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-[0_24px_64px_rgba(7,34,22,0.22)]">
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
