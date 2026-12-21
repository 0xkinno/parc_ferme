import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/styles.css';
import { Settings } from '../shared/Settings';

createRoot(document.getElementById('root')!).render(<StrictMode><div className="wrap"><h1>Parc Fermé settings</h1><Settings /></div></StrictMode>);
