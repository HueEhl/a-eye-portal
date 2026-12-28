import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';

// Pause the slow background animations while the tab is hidden, to save battery
function syncPaused() {
  document.documentElement.classList.toggle('aeye-paused', document.visibilityState === 'hidden');
}
document.addEventListener('visibilitychange', syncPaused);
syncPaused();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
