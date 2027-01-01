import '@fontsource/familjen-grotesk/400.css';
import '@fontsource/familjen-grotesk/600.css';
import '@fontsource/familjen-grotesk/700.css';
import '@fontsource/sofia-sans-extra-condensed/800.css';
import './ui/app.css';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { Guard } from './ui/Guard';
createRoot(document.getElementById('root')!).render(<Guard><App /></Guard>);
