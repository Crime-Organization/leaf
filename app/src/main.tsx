import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Fonte Lato servida pelo próprio aplicativo (sem chamar o Google: nada do usuário sai para terceiros),
// como no SEMPER.
import '@fontsource/lato/300.css';
import '@fontsource/lato/400.css';
import '@fontsource/lato/400-italic.css';
import '@fontsource/lato/700.css';
import '@fontsource/lato/900.css';
import './estilo.css';
import App from './App';

const raiz = document.getElementById('raiz');
if (!raiz) throw new Error('Faltou o elemento #raiz no index.html.');

createRoot(raiz).render(
  <StrictMode>
    <App />
  </StrictMode>
);
