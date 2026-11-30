import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { InvalidCredentialsError } from '../../infrastructure/sessionManager';
import type { SessionManager } from '../../infrastructure/sessionManager';
import { colors } from '../theme';

const DEMOS = [
  { label: 'Administrador', user: 'admin', pass: 'admin123', hint: 'IDs reales + alertas' },
  { label: 'Operador', user: 'operator', pass: 'operator123', hint: 'IDs enmascarados' },
];

export default function LoginScreen({ auth }: { auth: SessionManager }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await auth.login(username.trim(), password);
    } catch (e) {
      setError(e instanceof InvalidCredentialsError ? 'Usuario o contraseña incorrectos.' : 'No se pudo conectar con el servidor.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.wrap}>
        <Text style={styles.brand}>🚚 Simon Fleet</Text>
        <Text style={styles.h1}>Cada vehículo.{'\n'}En vivo. Anticipado.</Text>

        <View style={styles.card}>
          <TextInput
            style={styles.input}
            placeholder="Usuario"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            value={username}
            onChangeText={setUsername}
          />
          <TextInput
            style={styles.input}
            placeholder="Contraseña"
            placeholderTextColor={colors.muted}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={submit}
          />
          {error && <Text style={styles.error}>{error}</Text>}
          <Pressable style={[styles.btn, busy && { opacity: 0.6 }]} onPress={submit} disabled={busy || !username || !password}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnTxt}>Ingresar</Text>}
          </Pressable>

          <View style={styles.demos}>
            {DEMOS.map((d) => (
              <Pressable
                key={d.user}
                style={styles.demo}
                onPress={() => {
                  setUsername(d.user);
                  setPassword(d.pass);
                }}
              >
                <Text style={styles.demoTitle}>{d.label}</Text>
                <Text style={styles.demoHint}>{d.hint}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  wrap: { flex: 1, justifyContent: 'center', padding: 24, gap: 18 },
  brand: { color: colors.accent, fontSize: 18, fontWeight: '800' },
  h1: { color: colors.text, fontSize: 38, fontWeight: '800', lineHeight: 42 },
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 18, gap: 12, borderWidth: 1, borderColor: colors.border },
  input: { backgroundColor: colors.surface2, color: colors.text, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  error: { color: colors.bad },
  btn: { backgroundColor: colors.accent2, padding: 14, borderRadius: 12, alignItems: 'center' },
  btnTxt: { color: '#fff', fontWeight: '800', fontSize: 16 },
  demos: { flexDirection: 'row', gap: 10 },
  demo: { flex: 1, padding: 10, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border },
  demoTitle: { color: colors.text, fontWeight: '700' },
  demoHint: { color: colors.muted, fontSize: 11 },
});
