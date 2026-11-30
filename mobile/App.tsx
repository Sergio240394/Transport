import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Session } from './src/domain/types';
import { HttpFleetApi } from './src/infrastructure/httpFleetApi';
import { SessionManager } from './src/infrastructure/sessionManager';
import { WsGateway } from './src/infrastructure/wsGateway';
import DashboardScreen from './src/presentation/screens/DashboardScreen';
import LoginScreen from './src/presentation/screens/LoginScreen';
import { colors } from './src/presentation/theme';

export default function App() {
  // Composition root
  const services = useMemo(() => {
    const auth = new SessionManager();
    return { auth, api: new HttpFleetApi(auth), gateway: new WsGateway(auth) };
  }, []);

  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    const unsub = services.auth.subscribe(setSession);
    void services.auth.restore().then((s) => {
      setSession(s);
      setReady(true);
    });
    return unsub;
  }, [services]);

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center' }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {session ? (
        <DashboardScreen key={session.username} session={session} {...services} />
      ) : (
        <LoginScreen auth={services.auth} />
      )}
    </SafeAreaProvider>
  );
}
