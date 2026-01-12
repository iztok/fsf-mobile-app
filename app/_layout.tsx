import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, useRef } from 'react';
import { View } from 'react-native';
import { PaperProvider, ActivityIndicator } from 'react-native-paper';
import 'react-native-reanimated';
import 'react-native-get-random-values';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { AuthProvider, useAuth } from '@/contexts/auth-context';
import { lightTheme, darkTheme } from '@/constants/theme';
import { workSessionService } from '@/services/work-session';
import { syncService } from '@/services/sync';
import { backgroundTimerService } from '@/services/background-timer';

export const unstable_settings = {
  anchor: '(tabs)',
};

function RootLayoutNav() {
  const colorScheme = useColorScheme();
  const { isLoading, isAuthenticated } = useAuth();
  const segments = useSegments();
  const theme = colorScheme === 'dark' ? darkTheme : lightTheme;
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const hasCheckedSession = useRef(false);

  // Check for active work session on app launch
  useEffect(() => {
    if (isLoading || !isAuthenticated) {
      setIsCheckingSession(false);
      return;
    }

    const checkActiveSession = async () => {
      if (hasCheckedSession.current) return;
      hasCheckedSession.current = true;

      try {
        // Check for active session (this will auto-initialize the database)
        const session = await workSessionService.getActiveSession();

        if (session) {
          // Start sync service only if we have an active session
          syncService.startListening();

          // Restart notification if there's an active session
          if (!session.isPaused) {
            await backgroundTimerService.startNotification(session.projectName);
          } else {
            const totalSeconds = workSessionService.calculateTotalWorkSeconds(session);
            const duration = workSessionService.formatDuration(totalSeconds);
            await backgroundTimerService.showPausedNotification(
              session.projectName,
              duration
            );
          }

          // Navigate to work screen
          router.replace(`/plan/${session.planId}/work`);
        }
      } catch (error) {
        console.warn('Failed to check active session:', error);
        // Don't block app startup on session check failure
      } finally {
        setIsCheckingSession(false);
      }
    };

    checkActiveSession();
  }, [isLoading, isAuthenticated]);

  // Handle auth routing
  useEffect(() => {
    if (isLoading || isCheckingSession) return;

    const inAuthGroup = segments[0] === 'login';

    if (!isAuthenticated && !inAuthGroup) {
      router.replace('/login');
    } else if (isAuthenticated && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [isLoading, isAuthenticated, segments, isCheckingSession]);

  if (isLoading || isCheckingSession) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.colors.background }}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <PaperProvider theme={theme}>
      <Stack
        screenOptions={{
          headerStyle: {
            backgroundColor: theme.colors.surface,
          },
          headerTintColor: theme.colors.onSurface,
          contentStyle: {
            backgroundColor: theme.colors.background,
          },
        }}
      >
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="plan/[id]/index"
          options={{
            title: 'Plan Details',
            headerBackTitle: 'Back',
          }}
        />
        <Stack.Screen
          name="plan/[id]/report"
          options={{
            title: 'Add Report',
            presentation: 'modal',
            headerBackTitle: 'Back',
          }}
        />
        <Stack.Screen
          name="plan/[id]/work"
          options={{
            title: 'Work Session',
            headerBackTitle: 'Back',
            gestureEnabled: false, // Prevent accidental swipe back
          }}
        />
      </Stack>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
    </PaperProvider>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? darkTheme : lightTheme;

  return (
    <PaperProvider theme={theme}>
      <AuthProvider>
        <RootLayoutNav />
      </AuthProvider>
    </PaperProvider>
  );
}
