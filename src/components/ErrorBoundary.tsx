import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  public componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error handled gracefully by fallback UI without leaking internal details.
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen w-screen items-center justify-center bg-[#eef3ea] p-6 text-center text-[#1c2b1e]">
          <div className="w-full max-w-sm rounded-lg border border-[#c8d4c1] bg-[#f8faf6] p-6 shadow-sm">
            <h1 className="font-display text-2xl font-bold text-[#1a331d]">
              Something interrupted the game
            </h1>
            <p className="mt-2 text-sm text-[#4b5d4d]">
              The 3D garden view ran into an unexpected display issue. Reload to start fresh.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 w-full cursor-pointer rounded-md bg-[#2f7d32] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#266929] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c2b1e]"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
