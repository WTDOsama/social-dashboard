import '@fontsource-variable/hanken-grotesk';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './services/auth.jsx';
import { applyTheme } from './services/theme.js';

applyTheme();
createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <AuthProvider><App /></AuthProvider>
  </BrowserRouter>,
);
