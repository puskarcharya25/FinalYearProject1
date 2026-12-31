import '@fontsource/nunito/400.css';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import './index.css';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth.jsx';
import Shell from './components/Shell.jsx';
import { SECTIONS } from './lib/sections.js';
import Analytics from './pages/Analytics.jsx';
import ComingSoon from './pages/ComingSoon.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';

function Gate({ signedIn, children }) {
  const { status, refresh } = useAuth();
  if (status === 'loading') return <p className="p-8 text-muted" role="status">Loading…</p>;
  if (status === 'offline') {
    return (
      <div className="p-8">
        <p className="mb-3">Can’t reach the server. Check that it is running.</p>
        <button onClick={refresh} className="rounded-lg bg-brand px-4 py-2 font-medium text-white">Try again</button>
      </div>
    );
  }
  if (signedIn && status !== 'in') return <Navigate to="/login" replace />;
  if (!signedIn && status === 'in') return <Navigate to="/" replace />;
  return children;
}

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Gate><Login /></Gate>} />
        <Route path="/signup" element={<Gate><Signup /></Gate>} />
        <Route element={<Gate signedIn><Shell /></Gate>}>
          <Route path="/" element={<Home />} />
          <Route path="/analytics" element={<Analytics />} />
          {SECTIONS.filter((s) => s.soon).map((s) => (
            <Route key={s.path} path={s.path} element={<ComingSoon section={s} />} />
          ))}
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  </BrowserRouter>,
);
