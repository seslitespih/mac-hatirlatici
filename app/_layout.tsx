import { useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Font from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { I18nextProvider } from 'react-i18next';
import { initI18n } from '../i18n';
import i18n from '../i18n';
import { requestNotificationPermissions, configureNotifications } from '../services/notificationService';
import { registerDailyFetch } from '../services/groqService';
import { saveCountry, migrateTeamIds } from '../services/storageService';
import { initPurchases, needsPaywall } from '../services/subscriptionService';
import PaywallScreen from '../components/PaywallScreen';
import { ThemeProvider } from '../contexts/ThemeContext';
import { CountryProvider } from '../contexts/CountryContext';
import ErrorBoundary from '../components/ErrorBoundary';
import SurveyHost from '../components/SurveyHost';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [appReady, setAppReady] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);
  const appState = useRef<AppStateStatus>(AppState.currentState);

  // Ön plana gelince abonelik kontrolü
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (appState.current.match(/inactive|background/) && next === 'active') {
        needsPaywall().then(setShowPaywall).catch(() => {});
      }
      appState.current = next;
    });
    return () => sub.remove();
  }, []);

  // RevenueCat + background fetch: app göründükten SONRA başlat
  // (startup sırasında native crash riski varsa app hiç açılmasın diye)
  useEffect(() => {
    if (!appReady) return;
    try {
      initPurchases();
    } catch {}
    needsPaywall().then(setShowPaywall).catch(() => {});
    registerDailyFetch().catch(() => {});
  }, [appReady]);

  useEffect(() => {
    // Güvenlik ağı: 5sn içinde açılmazsa zorla aç
    const forceTimer = setTimeout(() => {
      setAppReady(true);
      SplashScreen.hideAsync().catch(() => {});
    }, 5000);

    async function prepare() {
      try {
        await Font.loadAsync({});
        await migrateTeamIds();
        const { detectedCountry } = await initI18n();
        if (detectedCountry) await saveCountry(detectedCountry);
        configureNotifications();
        requestNotificationPermissions().catch(() => {});
      } catch (e) {
        console.warn('App init error:', e);
      } finally {
        clearTimeout(forceTimer);
        setAppReady(true);
        SplashScreen.hideAsync().catch(() => {});
      }
    }
    prepare();

    return () => clearTimeout(forceTimer);
  }, []);

  // null döndürürken expo-router native splash'ı canlı tutar
  if (!appReady) return null;

  if (showPaywall) {
    return (
      <ErrorBoundary>
        <ThemeProvider>
          <I18nextProvider i18n={i18n}>
            <StatusBar style="dark" backgroundColor="#F0F5FF" />
            <PaywallScreen onSubscribed={() => setShowPaywall(false)} />
            <SurveyHost />
          </I18nextProvider>
        </ThemeProvider>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <I18nextProvider i18n={i18n}>
          <CountryProvider>
            <StatusBar style="dark" backgroundColor="transparent" translucent />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F0F5FF' } }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="+not-found" />
            </Stack>
            <SurveyHost />
          </CountryProvider>
        </I18nextProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
