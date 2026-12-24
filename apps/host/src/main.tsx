import '@fp/ui/theme.css';
import './host.css';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { start } from './nav.ts';
import { startSound } from './sound.ts';

startSound();
void start();
createRoot(document.getElementById('root')!).render(<App />);
