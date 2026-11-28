import React, { useId } from 'react';

interface BaseFieldProps {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
}

export type InputProps = BaseFieldProps & React.InputHTMLAttributes<HTMLInputElement>;

export function Input({
  label,
  required,
  error,
  hint,
  className = '',
  id,
  ...props
}: InputProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={fieldId} className="text-sm font-medium text-slate-700">
        {label}
        {required && <span className="ml-1 text-rose-600" aria-hidden="true">*</span>}
      </label>
      <input
        id={fieldId}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${fieldId}-err` : hint ? `${fieldId}-hint` : undefined}
        className={`h-10 w-full rounded-md border bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 focus:ring-[#0F5E59]/25 ${
          error
            ? 'border-rose-500 focus:border-rose-600'
            : 'border-slate-300 focus:border-[#0F5E59]'
        } disabled:bg-slate-50 disabled:text-slate-500`}
        {...props}
      />
      {error && (
        <p id={`${fieldId}-err`} className="text-xs text-rose-700">
          {error}
        </p>
      )}
      {!error && hint && (
        <p id={`${fieldId}-hint`} className="text-xs text-slate-500">
          {hint}
        </p>
      )}
    </div>
  );
}

export type SelectProps = BaseFieldProps &
  React.SelectHTMLAttributes<HTMLSelectElement> & {
    children: React.ReactNode;
  };

export function Select({
  label,
  required,
  error,
  hint,
  className = '',
  id,
  children,
  ...props
}: SelectProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={fieldId} className="text-sm font-medium text-slate-700">
        {label}
        {required && <span className="ml-1 text-rose-600" aria-hidden="true">*</span>}
      </label>
      <select
        id={fieldId}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${fieldId}-err` : hint ? `${fieldId}-hint` : undefined}
        className={`h-10 w-full rounded-md border bg-white px-3 text-sm text-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-[#0F5E59]/25 ${
          error
            ? 'border-rose-500 focus:border-rose-600'
            : 'border-slate-300 focus:border-[#0F5E59]'
        } disabled:bg-slate-50 disabled:text-slate-500`}
        {...props}
      >
        {children}
      </select>
      {error && (
        <p id={`${fieldId}-err`} className="text-xs text-rose-700">
          {error}
        </p>
      )}
      {!error && hint && (
        <p id={`${fieldId}-hint`} className="text-xs text-slate-500">
          {hint}
        </p>
      )}
    </div>
  );
}

export type TextareaProps = BaseFieldProps & React.TextareaHTMLAttributes<HTMLTextAreaElement>;

export function Textarea({
  label,
  required,
  error,
  hint,
  className = '',
  id,
  rows = 3,
  ...props
}: TextareaProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={fieldId} className="text-sm font-medium text-slate-700">
        {label}
        {required && <span className="ml-1 text-rose-600" aria-hidden="true">*</span>}
      </label>
      <textarea
        id={fieldId}
        rows={rows}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${fieldId}-err` : hint ? `${fieldId}-hint` : undefined}
        className={`w-full rounded-md border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 focus:ring-[#0F5E59]/25 ${
          error
            ? 'border-rose-500 focus:border-rose-600'
            : 'border-slate-300 focus:border-[#0F5E59]'
        }`}
        {...props}
      />
      {error && (
        <p id={`${fieldId}-err`} className="text-xs text-rose-700">
          {error}
        </p>
      )}
      {!error && hint && (
        <p id={`${fieldId}-hint`} className="text-xs text-slate-500">
          {hint}
        </p>
      )}
    </div>
  );
}
