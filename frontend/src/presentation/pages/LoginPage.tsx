import { Droplets, Loader2, MapPin, ShieldCheck, Truck } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { InvalidCredentialsError } from '../../infrastructure/sessionManager';
import { useServices } from '../services';

const DEMOS = [
  { label: 'Administrador', user: 'admin', pass: 'admin123', hint: 'IDs reales + alertas' },
  { label: 'Operador', user: 'operator', pass: 'operator123', hint: 'IDs enmascarados' },
];

export default function LoginPage() {
  const { auth } = useServices();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await auth.login(username.trim(), password);
    } catch (err) {
      setError(
        err instanceof InvalidCredentialsError
          ? 'Usuario o contraseña incorrectos.'
          : 'No se pudo conectar con el servidor. ¿Está encendido el backend?',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <div className="login-shell">
        <section className="login-art">
          <div className="brand brand-lg">
            <span className="brand-mark">
              <Truck size={22} />
            </span>
            Simon Fleet
          </div>

          <div>
            <h1>Tu flota, siempre a la vista.</h1>
            <p>
              Ubicación en vivo, autonomía de combustible anticipada y datos disponibles incluso sin conexión.
            </p>
          </div>

          <div className="float-cards" aria-hidden="true">
            <div className="float-card">
              <span className="float-ico">
                <MapPin size={18} />
              </span>
              <div>
                <strong>6 vehículos reportando</strong>
                <span>Mapa en tiempo real</span>
              </div>
            </div>
            <div className="float-card">
              <span className="float-ico warn">
                <Droplets size={18} />
              </span>
              <div>
                <strong>Truck 05 · 25 min de autonomía</strong>
                <span>Alerta predictiva</span>
              </div>
            </div>
            <div className="float-card">
              <span className="float-ico">
                <ShieldCheck size={18} />
              </span>
              <div>
                <strong>DEV-****-XC54</strong>
                <span>Privacidad por rol</span>
              </div>
            </div>
          </div>
        </section>

        <section className="login-form-wrap">
          <form className="login-card" onSubmit={submit}>
            <h2>Bienvenido</h2>
            <p className="muted">Inicia sesión para ver el estado de tu flota.</p>

            <label>
              Usuario
              <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required autoFocus />
            </label>
            <label>
              Contraseña
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </label>

            {error && <div className="form-error" role="alert">{error}</div>}

            <button className="btn btn-primary" disabled={busy}>
              {busy ? <Loader2 size={16} className="spin" /> : null} Ingresar
            </button>

            <div className="demo-title">Acceso de demostración</div>
            <div className="demo-row">
              {DEMOS.map((d) => (
                <button
                  type="button"
                  key={d.user}
                  className="demo"
                  onClick={() => {
                    setUsername(d.user);
                    setPassword(d.pass);
                  }}
                >
                  <strong>{d.label}</strong>
                  <span>{d.hint}</span>
                </button>
              ))}
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
