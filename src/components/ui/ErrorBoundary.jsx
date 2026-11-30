import { Component } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

/**
 * Catches render errors in a page so one bad record can't blank the whole app.
 * Give it a `resetKey` (e.g. the current path) so moving to another page clears the error.
 */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Page crashed:', error, info?.componentStack);
  }

  componentDidUpdate(prevProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="max-w-md mx-auto mt-12 p-6 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-neutral-950 text-center space-y-3">
        <div className="w-11 h-11 mx-auto rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center">
          <AlertTriangle className="w-5 h-5" />
        </div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">This page couldn't load</h2>
        <p className="text-sm text-slate-500 dark:text-neutral-400">
          Some data didn't look the way this page expected. Try again, or sync your data and reopen the page.
        </p>
        <p className="text-xs font-mono text-slate-400 break-words">{String(this.state.error?.message || this.state.error)}</p>
        <button
          type="button"
          onClick={() => this.setState({ error: null })}
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
        >
          <RotateCcw className="w-4 h-4" />
          Try again
        </button>
      </div>
    );
  }
}
