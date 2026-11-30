import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HttpFleetApi } from './infrastructure/httpFleetApi';
import { SessionManager } from './infrastructure/sessionManager';
import { WebSocketGateway } from './infrastructure/webSocketGateway';
import App from './presentation/App';
import { ServicesProvider } from './presentation/services';
import './presentation/styles.css';

// Composition root: the only place where concrete infrastructure is instantiated.
const auth = new SessionManager();
const services = { auth, api: new HttpFleetApi(auth), gateway: new WebSocketGateway(auth) };

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ServicesProvider value={services}>
      <App />
    </ServicesProvider>
  </StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
