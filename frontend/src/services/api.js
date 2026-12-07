import axios from 'axios';
import { useCallback, useEffect, useState } from 'react';

const tokenKey = 'barberhub.session';
export const storedToken = () => localStorage.getItem(tokenKey);
export function storeToken(token) {
  if (token) localStorage.setItem(tokenKey, token);
  else localStorage.removeItem(tokenKey);
}

const apiUrl = import.meta.env.MODE === 'render' ? '/api' : import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
export const api = axios.create({ baseURL: apiUrl.replace(/\/$/, ''), timeout: 20000 });
api.interceptors.request.use(config => {
  const token = storedToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
api.interceptors.response.use(response => response.data, error => {
  if (error.response?.status === 401 && !['/auth/login', '/auth/register'].includes(error.config?.url)) {
    if (error.config?.headers.Authorization === `Bearer ${storedToken()}`) {
      storeToken(null);
      window.dispatchEvent(new Event('barberhub:session-ended'));
    }
  }
  return Promise.reject(new Error(error.response?.data?.message || 'Không thể kết nối. Vui lòng thử lại.'));
});

export function useData(path, query = {}, keepPrevious = false) {
  const [state, setState] = useState({ data: null, loading: Boolean(path), error: '' });
  const [version, setVersion] = useState(0);
  const reload = useCallback((clear = false) => {
    if (clear) setState({ data: null, loading: true, error: '' });
    setVersion(value => value + 1);
  }, []);
  const params = JSON.stringify(query);
  useEffect(() => {
    if (!path) {
      setState({ data: null, loading: false, error: '' });
      return;
    }
    const controller = new AbortController();
    setState(value => ({ ...value, data: keepPrevious ? value.data : null, loading: true, error: '' }));
    api.get(path, { params: JSON.parse(params), signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setState({ loading: false, data, error: '' });
    }).catch(error => {
      if (!controller.signal.aborted) setState(value => ({ ...value, loading: false, error: error.message }));
    });
    return () => controller.abort();
  }, [path, params, version, keepPrevious]);
  return { ...state, reload };
}

export function uploadImage(resource, id, file) {
  const data = new FormData();
  data.append('image', file);
  return api.post(`/images/${resource}/${id}`, data, { timeout: 25000 });
}
