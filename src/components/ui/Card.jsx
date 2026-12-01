export const Card = ({ title, subtitle, icon: Icon, action, children, className = '', noPadding = false }) => {
  return (
    <div className={`rounded-xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden ${className}`}>
      {(title || action) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-b border-slate-100 dark:border-neutral-800">
          <div className="flex items-center gap-3 min-w-0">
            {Icon && (
              <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-neutral-900 text-slate-600 dark:text-neutral-300 flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" strokeWidth={1.8} />
              </div>
            )}
            <div className="min-w-0">
              {title && <h3 className="text-sm font-semibold text-slate-900 dark:text-white sm:truncate">{title}</h3>}
              {subtitle && <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">{subtitle}</p>}
            </div>
          </div>
          {action && <div className="shrink-0 self-start sm:self-auto">{action}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-4'}>
        {children}
      </div>
    </div>
  );
};
