// Host page for app/App.tsx. Only app/ is uploaded to the course; this file
// exists so the same component can run locally and on GitHub Pages.
import {createRoot} from 'react-dom/client';
import App from '../app/App';

createRoot(document.getElementById('root')!).render(<App />);
