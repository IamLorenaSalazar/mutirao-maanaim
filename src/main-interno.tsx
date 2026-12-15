import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import AppInterno from './AppInterno';
import { ProtecaoErros } from './components/ui';
import './estilos.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ProtecaoErros>
      <AppInterno />
    </ProtecaoErros>
  </StrictMode>,
);
