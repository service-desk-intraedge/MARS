import { Component } from 'react'

export default class AppErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main role="alert" className="mx-auto mt-16 max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-slate-800 shadow-sm">
        <h1 className="text-xl font-semibold">This page could not be displayed</h1>
        <p className="mt-2 text-sm">Reload the page to retry. If the issue continues, return to the dashboard and contact your support team.</p>
        <div className="mt-5 flex gap-3">
          <button className="rounded-lg bg-indigo-700 px-4 py-2 text-white" onClick={() => window.location.reload()}>Reload page</button>
          <button className="rounded-lg border border-slate-300 px-4 py-2" onClick={() => { window.location.hash = '#/'; window.location.reload() }}>Dashboard</button>
        </div>
      </main>
    )
  }
}
