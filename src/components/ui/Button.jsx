import { Loader2 } from 'lucide-react';

export const Button = ({
  children,
  onClick,
  variant = 'primary',
  size = 'md',
  type = 'button',
  disabled = false,
  isLoading = false,
  icon: Icon,
  className = '',
  title = '',
  fullWidth = false,
  ...rest
}) => {
  const baseStyles =
    'inline-flex items-center justify-center font-medium rounded-lg select-none transition-colors duration-150 ' +
    'focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ' +
    'disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]';

  const variants = {
    primary: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    secondary: 'bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-neutral-900 dark:hover:bg-neutral-800 dark:text-neutral-200',
    outline: 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 dark:bg-transparent dark:text-neutral-200 dark:border-neutral-800 dark:hover:bg-neutral-900',
    danger: 'bg-rose-600 hover:bg-rose-700 text-white',
    success: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    ghost: 'bg-transparent hover:bg-slate-100 text-slate-600 dark:text-neutral-300 dark:hover:bg-neutral-900'
  };

  const sizes = {
    sm: 'text-xs px-3 py-1.5 gap-1.5 min-h-8',
    md: 'text-sm px-4 py-2 gap-2 min-h-10',
    lg: 'text-base px-5 py-3 gap-2 min-h-12'
  };

  return (
    <button
      {...rest}
      type={type}
      onClick={onClick}
      disabled={disabled || isLoading}
      title={title}
      className={`${baseStyles} ${variants[variant] || variants.primary} ${sizes[size] || sizes.md} ${fullWidth ? 'w-full' : ''} ${className}`}
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : Icon ? (
        <Icon className={size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-5 h-5' : 'w-4 h-4'} />
      ) : null}
      {children}
    </button>
  );
};
