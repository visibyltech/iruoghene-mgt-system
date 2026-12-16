import React from 'react';
import { SCHOOL_LOGO_URL, SCHOOL_MOTTO, SCHOOL_NAME } from '../types/smis';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected application error occurred.',
    };
  }

  override render() {
    if (this.state.hasError) {
      let parsedDetail = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed && parsed.error) {
          parsedDetail = `${parsed.error} (${parsed.operationType || 'operation'} on ${parsed.path || 'record'})`;
        }
      } catch {
        // plain error string
      }

      return (
        <div className="min-h-screen bg-[#F6FAF7] flex items-center justify-center p-6">
          <div className="w-full max-w-lg rounded-xl border border-[#D8E6DC] bg-white p-8 text-center">
            <img
              src={SCHOOL_LOGO_URL}
              alt={SCHOOL_NAME}
              className="mx-auto h-16 w-16 rounded-full object-contain border border-[#D8E6DC]"
            />
            <p className="mt-4 text-xs font-medium tracking-wide text-[#118A27]">
              {SCHOOL_NAME} · {SCHOOL_MOTTO}
            </p>
            <h1 className="mt-2 text-xl font-semibold text-[#0D2112]">
              Operation Could Not Be Completed
            </h1>
            <p className="mt-2 text-sm text-[#4E6554] break-words">
              {parsedDetail}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 rounded-lg bg-[#0B4217] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#118A27] transition-colors cursor-pointer"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
