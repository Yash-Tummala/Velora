import { Component } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || "Something went wrong while rendering this screen."
    };
  }

  componentDidCatch(error, info) {
    // Keep console logging for debugging without crashing the entire tab
    console.error("Velora ErrorBoundary caught:", error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="auth-shell">
        <div className="ambient-sky" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className="auth-card" style={{ textAlign: "center", alignItems: "center" }}>
          <div className="empty-icon" style={{ marginBottom: 4 }}>
            <AlertTriangle size={24} />
          </div>
          <h1 style={{ margin: 0, fontSize: 24 }}>Something went wrong</h1>
          <p style={{ margin: 0, color: "var(--muted)", fontSize: 13, lineHeight: 1.6 }}>
            {this.state.message}
          </p>
          <p style={{ margin: 0, color: "var(--subtle)", fontSize: 12 }}>
            Your saved IndexedDB and Supabase data are safe.
          </p>
          <div className="inline-actions" style={{ justifyContent: "center", marginTop: 6 }}>
            <button
              type="button"
              className="primary-button"
              onClick={() => window.location.reload()}
            >
              <RotateCcw size={15} /> Reload Velora
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                this.setState({ hasError: false, message: "" });
                window.location.href = "/";
              }}
            >
              Go to Overview
            </button>
          </div>
        </div>
      </div>
    );
  }
}
