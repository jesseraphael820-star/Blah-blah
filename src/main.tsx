import { createRoot } from 'react-dom/client';
import '@fontsource-variable/hanken-grotesk';
import '@fontsource-variable/jetbrains-mono';
import './styles/tokens.css';
import './styles/globals.css';
import './styles/materials.css';
import './styles/animations.css';
import './styles/shell.css';
import './styles/windows.css';
import './styles/apps.css';
import { DesktopEnvironment } from './app/DesktopEnvironment';
import { SystemProvider } from './app/SystemProvider';

createRoot(document.getElementById('root')!).render(<SystemProvider><DesktopEnvironment /></SystemProvider>);
