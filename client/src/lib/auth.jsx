import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

// status is one of: loading, in, out, offline
export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading' });

  const refresh = useCallback(async () => {
    try {
      setState({ status: 'in', ...(await api('/auth/me')) });
    } catch (err) {
      setState({ status: err.status === 401 ? 'out' : 'offline' });
    }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const signup = async (body) => { await api('/auth/signup', { method: 'POST', body }); await refresh(); };
  const login = async (body) => { await api('/auth/login', { method: 'POST', body }); await refresh(); };
  const logout = async () => { await api('/auth/logout', { method: 'POST' }); setState({ status: 'out' }); };

  return (
    <AuthContext.Provider value={{ ...state, refresh, signup, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
