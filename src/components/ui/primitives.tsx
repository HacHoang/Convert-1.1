import React from 'react';

export type ControlSize = 'sm' | 'md' | 'lg';
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

const join = (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(' ');

export function buttonClassName({
  variant = 'secondary',
  size = 'md',
  fullWidth = false,
  className,
}: {
  variant?: ButtonVariant;
  size?: ControlSize;
  fullWidth?: boolean;
  className?: string;
} = {}) {
  return join('ui-button', `ui-button-${variant}`, `ui-control-${size}`, fullWidth && 'ui-control-full', className);
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ControlSize;
  fullWidth?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button({
  variant = 'secondary', size = 'md', fullWidth = false, type = 'button', className, ...props
}, ref) {
  return <button ref={ref} type={type} className={buttonClassName({ variant, size, fullWidth, className })} {...props} />;
});

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  'aria-label': string;
  variant?: ButtonVariant;
  size?: ControlSize;
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton({
  variant = 'ghost', size = 'md', type = 'button', className, children, ...props
}, ref) {
  return <button ref={ref} type={type} className={join('ui-icon-button', `ui-button-${variant}`, `ui-control-${size}`, className)} {...props}>{children}</button>;
});

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  controlSize?: ControlSize;
  invalid?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input({
  controlSize = 'md', invalid = false, className, ...props
}, ref) {
  return <input ref={ref} aria-invalid={invalid || undefined} className={join('ui-input', `ui-control-${controlSize}`, className)} {...props} />;
});

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  controlSize?: ControlSize;
  fullWidth?: boolean;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select({
  controlSize = 'md', fullWidth = false, className, children, ...props
}, ref) {
  return <select ref={ref} className={join('ui-select', `ui-control-${controlSize}`, fullWidth && 'ui-control-full', className)} {...props}>{children}</select>;
});

export type ToggleProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'>;

export const Toggle = React.forwardRef<HTMLInputElement, ToggleProps>(function Toggle({ className, ...props }, ref) {
  return <input ref={ref} type="checkbox" role="switch" className={join('ui-toggle', className)} {...props} />;
});

export interface ToolbarProps extends React.HTMLAttributes<HTMLDivElement> {
  label: string;
  compact?: boolean;
}

export const Toolbar = React.forwardRef<HTMLDivElement, ToolbarProps>(function Toolbar({
  label, compact = false, className, children, ...props
}, ref) {
  return <div ref={ref} role="toolbar" aria-label={label} className={join('ui-toolbar', compact && 'ui-toolbar-compact', className)} {...props}>{children}</div>;
});

export interface PanelProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'section' | 'div';
}

export const Panel = React.forwardRef<HTMLElement, PanelProps>(function Panel({ as = 'section', className, children, ...props }, ref) {
  return React.createElement(as, { ref, className: join('ui-panel', className), ...props }, children);
});

export interface EmptyStateProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}

export const EmptyState = React.forwardRef<HTMLDivElement, EmptyStateProps>(function EmptyState({
  icon, title, description, actions, className, ...props
}, ref) {
  return <div ref={ref} className={join('ui-empty-state', className)} {...props}>
    {icon && <div className="ui-empty-state-icon" aria-hidden="true">{icon}</div>}
    <div className="ui-empty-state-title">{title}</div>
    {description && <div className="ui-empty-state-description">{description}</div>}
    {actions && <div className="ui-empty-state-actions">{actions}</div>}
  </div>;
});
