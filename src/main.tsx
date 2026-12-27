import '@fontsource-variable/instrument-sans/wdth.css';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './ui/App.tsx';
import { embedded } from './embed.ts';
import { watchViewport } from './viewport.ts';

// Inside Manahoard the page has the size of its frame, not of the screen.
if (embedded()) document.documentElement.classList.add('framed');
else watchViewport();

createRoot(document.getElementById('root')!).render(<App />);
