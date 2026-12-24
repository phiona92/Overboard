import '@fontsource-variable/instrument-sans/wdth.css';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './ui/App.tsx';
import { watchViewport } from './viewport.ts';

watchViewport();

createRoot(document.getElementById('root')!).render(<App />);
