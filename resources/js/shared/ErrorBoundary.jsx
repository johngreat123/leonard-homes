/* Catches a crash in one screen so the rest of the dashboard keeps working. */
import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error('Screen error:', error, info?.componentStack); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card panel crash" role="alert">
        <h2>Something went wrong on this screen</h2>
        <p className="muted">The rest of the dashboard still works. Reload to try again; if it keeps happening, tell your administrator what you were doing.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={() => location.reload()}>Reload</button>
          <button className="btn btn-ghost" onClick={() => this.setState({ error: null })}>Try again</button>
        </div>
      </div>
    );
  }
}
