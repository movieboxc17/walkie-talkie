import { useEffect, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { keycloak, keycloakConfigured, initKeycloak } from './auth/keycloak.js';
import Dashboard from './pages/Dashboard.jsx';
import ChannelView from './pages/ChannelView.jsx';

function SetupNotice() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="max-w-lg bg-panelLight border border-accentDim/40 rounded-2xl p-8 text-center space-y-3">
        <div className="text-4xl">📻</div>
        <h1 className="text-xl font-semibold text-accent">Keycloak isn't configured yet</h1>
        <p className="text-slate-300 text-sm">
          Set <code className="text-warn">VITE_KEYCLOAK_URL</code>,{' '}
          <code className="text-warn">VITE_KEYCLOAK_REALM</code> and{' '}
          <code className="text-warn">VITE_KEYCLOAK_CLIENT_ID</code> in{' '}
          <code className="text-warn">client/.env</code> to enable sign-in.
        </p>
      </div>
    </div>
  );
}

function LoginGate({ children }) {
  const [ready, setReady] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    if (!keycloakConfigured) {
      setReady(true);
      return;
    }
    initKeycloak().then((auth) => {
      setAuthenticated(auth);
      setReady(true);
    });
  }, []);

  if (!keycloakConfigured) return <SetupNotice />;
  if (!ready) {
    return <div className="min-h-screen flex items-center justify-center text-accent">Loading…</div>;
  }
  if (!authenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md bg-panelLight border border-accentDim/40 rounded-2xl p-10 text-center space-y-6">
          <div className="text-5xl">📻</div>
          <h1 className="text-2xl font-bold text-accent">Walkie</h1>
          <p className="text-slate-300 text-sm">
            Push-to-talk channels for you and your crew. Sign in to tune in.
          </p>
          <button
            onClick={() => keycloak.login()}
            className="w-full bg-accent text-panel font-semibold rounded-xl py-3 hover:opacity-90 transition"
          >
            Sign in
          </button>
        </div>
      </div>
    );
  }
  return children;
}

export default function App() {
  return (
    <LoginGate>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/channels/:id" element={<ChannelView />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </LoginGate>
  );
}
