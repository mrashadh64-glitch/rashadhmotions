import { Component, type ErrorInfo, type ReactNode } from 'react';
import { FirebaseProvider } from './firebase/FirebaseContext';
import {
  installClientErrorCollectors,
  recordClientRuntimeError,
} from './techman/clientTelemetry';
import { TechmanVideoStudioApp } from './techman/components/TechmanVideoStudioApp';

installClientErrorCollectors();

class StudioErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'Unexpected studio error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Studio boundary caught error:', error, info);
    recordClientRuntimeError({
      kind: 'react_boundary',
      message: error.message || 'React ErrorBoundary caught exception',
      source: info.componentStack?.trim().split('\n')[0] || 'StudioErrorBoundary',
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#101114] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-white/10 bg-[#17181C] p-6 space-y-4">
            <h1 className="text-lg font-bold">Studio Recovered from an Error</h1>
            <p className="text-xs text-[#A1A1AA] break-words">{this.state.message}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="px-4 py-2 rounded-lg bg-[#3B82F6] text-xs font-semibold text-white cursor-pointer hover:bg-[#2563EB]"
              >
                Return to Studio
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-lg border border-white/15 bg-white/5 text-xs font-semibold text-white cursor-pointer hover:bg-white/10"
              >
                Reload Studio
              </button>
              <button
                type="button"
                onClick={() => {
                  const text = `TECHMAN PRO STUDIO Diagnostic\nError: ${this.state.message}\nRoute: ${window.location.hash || '#/'}\nTime: ${new Date().toISOString()}`;
                  void navigator.clipboard?.writeText(text).catch(() => {});
                }}
                className="px-4 py-2 rounded-lg border border-white/15 bg-white/5 text-xs font-medium text-white/80 cursor-pointer hover:bg-white/10"
              >
                Copy Diagnostic Details
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <StudioErrorBoundary>
      <FirebaseProvider>
        <TechmanVideoStudioApp />
      </FirebaseProvider>
    </StudioErrorBoundary>
  );
}
