import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/saira-extra-condensed/800.css';
import './ui/app.css';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { Guard } from './ui/Guard';
createRoot(document.getElementById('root')!).render(<Guard><App /></Guard>);
