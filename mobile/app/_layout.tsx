import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import 'react-native-reanimated';

import { AppConfigProvider } from '@/src/context/AppConfigContext';
import { useTheme } from '@/src/theme/useTheme';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return (
    <AppConfigProvider>
      <RootLayoutNav />
    </AppConfigProvider>
  );
}

function RootLayoutNav() {
  const theme = useTheme();

  const navTheme = {
    ...(theme.isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(theme.isDark ? DarkTheme.colors : DefaultTheme.colors),
      primary: theme.tint,
      background: theme.groupedBg,
      card: theme.surface,
      text: theme.label,
      border: theme.separator,
      notification: theme.tint,
    },
  };

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
          headerTintColor: theme.tint,
          headerStyle: { backgroundColor: theme.groupedBg },
          headerTitleStyle: {
            color: theme.label,
            fontSize: 17,
            fontWeight: '600',
          },
          contentStyle: { backgroundColor: theme.groupedBg },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="money-in"
          options={{ title: 'Money In' }}
        />
        <Stack.Screen
          name="drilldown"
          options={{ title: 'Transactions' }}
        />
        <Stack.Screen
          name="transaction/[id]"
          options={{ title: 'Transaction' }}
        />
        <Stack.Screen
          name="import"
          options={{ presentation: 'modal', headerShown: false }}
        />
      </Stack>
    </ThemeProvider>
  );
}
