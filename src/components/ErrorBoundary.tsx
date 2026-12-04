import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
  isFreeDailyReadQuota: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isQuotaError: false,
      isFreeDailyReadQuota: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || 'An unexpected error occurred.';
    let readable = raw;
    try {
      const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
      if (parsed.error) {
        readable = `${parsed.error}${parsed.path ? ` (${parsed.operationType ?? 'op'} on ${parsed.path})` : ''}`;
      }
    } catch {
      // keep raw message
    }

    const isQuotaError = readable.toLowerCase().includes('quota exceeded');
    const isFreeDailyReadQuota = readable.includes(
      "Quota exceeded for quota metric 'Free daily read units per project (free tier database)'"
    );

    return {
      hasError: true,
      message: readable,
      isQuotaError,
      isFreeDailyReadQuota,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  handleReset = () => {
    this.setState({
      hasError: false,
      message: '',
      isQuotaError: false,
      isFreeDailyReadQuota: false,
    });
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const upgradeUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/data?openUpgradeDialog=true`;

    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-center gap-3 text-[#DC2626] mb-4">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h1 className="text-xl font-bold text-slate-900">Something interrupted the session</h1>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed mb-4">
            {this.state.isQuotaError
              ? 'Your Firestore free-tier daily quota has been reached. Quotas reset the next day.'
              : 'We ran into a database or permission issue while loading your data.'}
          </p>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs font-mono text-slate-700 break-words mb-6">
            {this.state.message}
          </div>

          {this.state.isFreeDailyReadQuota && (
            <p className="text-xs text-slate-600 mb-6">
              You can review or upgrade your database quota in the{' '}
              <a
                href={upgradeUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[#1D4ED8] underline hover:text-[#1E40AF]"
              >
                Firebase Console
              </a>
              .
            </p>
          )}

          <button
            type="button"
            onClick={this.handleReset}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-4 h-4" />
            Reload Prashna
          </button>
        </div>
      </div>
    );
  }
}
