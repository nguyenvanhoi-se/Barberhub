import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/be-vietnam-pro/400.css';
import '@fontsource-variable/be-vietnam-pro/500.css';
import '@fontsource-variable/be-vietnam-pro/600.css';
import '@fontsource-variable/be-vietnam-pro/700.css';
import '@fontsource-variable/be-vietnam-pro/800.css';
import './styles.css';
import App from './App.jsx';
import { AuthProvider } from './contexts/Auth.jsx';

createRoot(document.getElementById('root')).render(
  <BrowserRouter><AuthProvider><App /></AuthProvider></BrowserRouter>
);
