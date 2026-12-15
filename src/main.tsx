import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ProtecaoErros } from './components/ui';
import './estilos.css';

// Endereço antigo do painel: leva para o link interno novo.
if (window.location.hash.startsWith('#/admin')) window.location.replace('/interno/');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ProtecaoErros>
      <App />
    </ProtecaoErros>
  </StrictMode>,
);
