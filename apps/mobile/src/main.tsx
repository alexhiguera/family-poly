import '@fp/ui/theme.css';
import './mobile.css';
import { connect } from '@fp/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { startFeedback } from './feedback.ts';
import { prepareRestore } from './session.ts';

prepareRestore();
connect();
startFeedback();
// Safari ignora `maximum-scale`: se evita el zoom con gestos dentro del mando.
document.addEventListener('gesturestart', (e) => e.preventDefault());
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
