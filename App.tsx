import { Component, PropsWithChildren, useEffect } from 'react';
import { AppState, Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { dark, light, Palette, usePalette } from './src/theme';
import { hydrate, sync, useCatalog } from './src/store';
import { Explorer, Details } from './src/screens';

export type Routes = { Explorer: undefined; Details: { id: string; name: string } };
const Stack = createNativeStackNavigator<Routes>();

class Boundary extends Component<PropsWithChildren, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <Recovery retry={() => this.setState({ failed: false })} /> : this.props.children;
  }
}
function Recovery({ retry }: { retry: () => void }) {
  const colors = usePalette();
  return (
    <View style={[styles.recovery, { backgroundColor: colors.bg }]}>
      <Text style={{ color: colors.ink }}>This screen could not be opened.</Text>
      <Pressable accessibilityRole="button" onPress={retry} style={{ padding: 16 }}>
        <Text style={{ color: colors.accent }}>Try again</Text>
      </Pressable>
    </View>
  );
}

export default function App() {
  const isDark = useColorScheme() === 'dark';
  const color = isDark ? dark : light;
  const theme = isDark ? DarkTheme : DefaultTheme;
  useEffect(() => {
    void hydrate();
    const unsubscribe = NetInfo.addEventListener(state => {
      const previous = useCatalog.getState().online;
      const online = state.isConnected === false || state.isInternetReachable === false
        ? false : state.isConnected === true ? true : null;
      useCatalog.setState({ online });
      if (online === true && previous !== true) void sync(previous === false);
    });
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void sync();
    });
    return () => { unsubscribe(); subscription.remove(); };
  }, []);
  return (
    <SafeAreaProvider>
      <Palette.Provider value={color}>
        <Boundary>
          <NavigationContainer theme={{ ...theme, colors: {
            ...theme.colors, primary: color.accent, background: color.bg,
            card: color.bg, text: color.ink, border: color.line,
          } }}>
            <Stack.Navigator screenOptions={{ headerShadowVisible: false }}>
              <Stack.Screen name="Explorer" options={{ headerShown: false }}>
                {props => <Boundary><Explorer {...props} /></Boundary>}
              </Stack.Screen>
              <Stack.Screen name="Details" options={({ route }) => ({ title: route.params.name })}>
                {props => <Boundary><Details {...props} /></Boundary>}
              </Stack.Screen>
            </Stack.Navigator>
          </NavigationContainer>
        </Boundary>
      </Palette.Provider>
    </SafeAreaProvider>
  );
}
const styles = StyleSheet.create({ recovery: { flex: 1, alignItems: 'center', justifyContent: 'center' } });
