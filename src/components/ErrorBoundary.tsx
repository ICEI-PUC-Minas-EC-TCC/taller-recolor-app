// src/components/ErrorBoundary.tsx
// React only lets you catch render errors with a class component (no hook
// equivalent exists). Without this, any render-time exception anywhere in
// the tree unmounts everything and leaves a silent blank/white window —
// exactly the kind of failure mode this project has spent several sessions
// debugging (usually for other reasons, but a real render crash would look
// identical and be much harder to tell apart without this).

import React from "react";

interface Props {
    children: React.ReactNode;
}

interface State {
    error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
    state: State = { error: null };

    static getDerivedStateFromError(error: Error): State {
        return { error };
    }

    componentDidCatch(error: Error, info: React.ErrorInfo) {
        console.error("[ErrorBoundary] Render crash:", error, info.componentStack);
    }

    render() {
        if (this.state.error) {
            return (
                <div className="w-screen h-screen flex flex-col items-center justify-center gap-4 bg-bg text-fg p-8">
                    <h1 className="text-2xl font-semibold">Algo quebrou</h1>
                    <p className="text-fg-secondary max-w-xl text-center break-words">
                        {this.state.error.message}
                    </p>
                    <button
                        onClick={() => this.setState({ error: null })}
                        className="px-4 h-10 text-sm font-medium text-fg border border-border hover:border-border-strong hover:bg-surface-4 transition-colors duration-100 ease-taller"
                    >
                        Tentar de novo
                    </button>
                </div>
            );
        }
        return this.props.children;
    }
}

export default ErrorBoundary;
