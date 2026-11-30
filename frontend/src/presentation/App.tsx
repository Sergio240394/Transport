import DashboardPage from './pages/DashboardPage';
import LoginPage from './pages/LoginPage';
import { useSession } from './services';

export default function App() {
  const session = useSession();
  // `key` guarantees a clean remount (state + caches) when a different user signs in.
  return session ? <DashboardPage key={session.username} session={session} /> : <LoginPage />;
}
