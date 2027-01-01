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
import Assistant from './pages/Assistant.jsx';
import Channels from './pages/Channels.jsx';
import ComingSoon from './pages/ComingSoon.jsx';
import Contact from './pages/Contact.jsx';
import Contacts from './pages/Contacts.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import Home from './pages/Home.jsx';
import Knowledge from './pages/Knowledge.jsx';
import Login from './pages/Login.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
import Shop from './pages/Shop.jsx';
import Signup from './pages/Signup.jsx';
import Tickets from './pages/Tickets.jsx';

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
        <Route path="/forgot-password" element={<Gate><ForgotPassword /></Gate>} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route element={<Gate signedIn><Shell /></Gate>}>
          <Route path="/" element={<Home />} />
          <Route path="/contacts" element={<Contacts />} />
          <Route path="/contacts/:id" element={<Contact />} />
          <Route path="/tickets" element={<Tickets />} />
          <Route path="/channels" element={<Channels />} />
          <Route path="/knowledge" element={<Knowledge />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/assistant" element={<Assistant />} />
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
