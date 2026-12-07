import { createContext, useContext, useEffect, useState } from 'react';
import { api, storeToken, storedToken } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(storedToken()));
  const [error, setError] = useState('');
  async function restore() {
    setLoading(true);
    setError('');
    try { setUser(await api.get('/auth/me')); }
    catch (problem) { if (storedToken()) setError(problem.message); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    function reset() { setUser(null); setError(''); }
    window.addEventListener('barberhub:session-ended', reset);
    if (storedToken()) restore();
    return () => window.removeEventListener('barberhub:session-ended', reset);
  }, []);
  function accept(data) {
    storeToken(data.token);
    setError('');
    setUser(data.user);
  }
  async function logout() {
    try { await api.post('/auth/logout'); }
    finally { storeToken(null); setUser(null); }
  }
  return <AuthContext.Provider value={{ user, loading, error, restore, accept, logout, setUser }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
