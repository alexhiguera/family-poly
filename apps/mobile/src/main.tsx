import '@fp/ui/theme.css';
import { connect, Logo } from '@fp/ui';
import { createRoot } from 'react-dom/client';

connect();
createRoot(document.getElementById('root')!).render(<Logo />);
