import React, { useCallback, useState } from 'react';
import { View, ScrollView, StyleSheet, Linking, Alert } from 'react-native';
import { Text, Surface, Chip, Button, Divider, ActivityIndicator, List, useTheme } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { api } from '@/services/api';
import { workSessionService } from '@/services/work-session';
import { syncService } from '@/services/sync';
import { backgroundTimerService } from '@/services/background-timer';
import { Plan } from '@/types';
import { StatusColors, StatusLabels } from '@/constants/theme';

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function formatTime(timeString: string | null): string {
  if (!timeString) return 'Not specified';
  const [hours, minutes] = timeString.split(':');
  const date = new Date();
  date.setHours(parseInt(hours, 10), parseInt(minutes, 10));
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export default function PlanDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isStarting, setIsStarting] = useState(false);
  const [hasActiveSession, setHasActiveSession] = useState(false);
  const theme = useTheme();

  const fetchPlan = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    try {
      const data = await api.getPlan(id);
      setPlan(data);
    } catch (error) {
      console.error('Failed to fetch plan:', error);
    } finally {
      setIsLoading(false);
    }

    // Check for active session separately (don't block plan loading)
    try {
      const session = await workSessionService.getActiveSession();
      setHasActiveSession(session?.planId === id);
    } catch (error) {
      console.warn('Failed to check active session:', error);
      setHasActiveSession(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      fetchPlan();
    }, [fetchPlan])
  );

  const openMaps = () => {
    if (!plan?.location) return;
    const address = [plan.location.address, plan.location.city].filter(Boolean).join(', ');
    const url = `https://maps.apple.com/?q=${encodeURIComponent(address)}`;
    Linking.openURL(url);
  };

  const handleStartWork = async () => {
    if (!plan || !id) return;

    setIsStarting(true);
    try {
      // 1. Call API to mark plan as in_progress
      if (plan.status === 'pending') {
        await api.startPlanWork(id);
      }

      // 2. Create local work session
      const session = await workSessionService.startSession(
        id,
        plan.project.name,
        plan.location.name
      );

      // 3. Start sync service
      syncService.startListening();

      // 4. Sync the first time log
      if (session.timeLogs.length > 0) {
        await syncService.syncTimeLog(session.timeLogs[0]);
      }

      // 5. Start notification
      await backgroundTimerService.startNotification(plan.project.name);

      // 6. Navigate to work screen
      router.push(`/plan/${id}/work`);
    } catch (error) {
      console.error('Failed to start work:', error);
      Alert.alert('Error', 'Failed to start work. Please try again.');
    } finally {
      setIsStarting(false);
    }
  };

  const handleContinueWork = () => {
    if (!id) return;
    router.push(`/plan/${id}/work`);
  };

  if (isLoading) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (!plan) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <Text variant="bodyLarge">Plan not found</Text>
      </View>
    );
  }

  const statusStyle = StatusColors[plan.status] || StatusColors.pending;
  const canStartWork = !plan.has_report && (plan.status === 'pending' || plan.status === 'in_progress');

  const renderFooterButton = () => {
    if (hasActiveSession) {
      return (
        <Button
          mode="contained"
          icon="play-circle"
          onPress={handleContinueWork}
          style={styles.addReportButton}
          contentStyle={styles.addReportButtonContent}
        >
          Continue Work
        </Button>
      );
    }

    if (plan.status === 'pending') {
      return (
        <Button
          mode="contained"
          icon="play"
          onPress={handleStartWork}
          loading={isStarting}
          disabled={isStarting}
          style={styles.addReportButton}
          contentStyle={styles.addReportButtonContent}
        >
          Start Work
        </Button>
      );
    }

    if (plan.status === 'in_progress' && !plan.has_report) {
      return (
        <Button
          mode="contained"
          icon="play"
          onPress={handleStartWork}
          loading={isStarting}
          disabled={isStarting}
          style={styles.addReportButton}
          contentStyle={styles.addReportButtonContent}
        >
          Resume Work
        </Button>
      );
    }

    return null;
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.content}>
        <View style={styles.section}>
          <View style={styles.statusRow}>
            <Chip
              style={{ backgroundColor: statusStyle.background }}
              textStyle={{ color: statusStyle.text, fontWeight: '600' }}
            >
              {StatusLabels[plan.status]}
            </Chip>
            {plan.has_report && (
              <View style={styles.reportCompletedBadge}>
                <MaterialCommunityIcons name="check-circle" size={16} color="#059669" />
                <Text variant="bodySmall" style={{ color: '#059669', fontWeight: '500' }}>
                  Report submitted
                </Text>
              </View>
            )}
            {hasActiveSession && (
              <View style={styles.reportCompletedBadge}>
                <MaterialCommunityIcons name="timer-sand" size={16} color="#F59E0B" />
                <Text variant="bodySmall" style={{ color: '#F59E0B', fontWeight: '500' }}>
                  Work in progress
                </Text>
              </View>
            )}
          </View>

          <Text variant="headlineSmall" style={styles.projectName}>
            {plan.project.name}
          </Text>
          {plan.project.description && (
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              {plan.project.description}
            </Text>
          )}
        </View>

        <Surface style={styles.infoCard} elevation={1}>
          <List.Item
            title="Date"
            description={formatDate(plan.planned_date)}
            left={(props) => (
              <List.Icon {...props} icon="calendar" color={theme.colors.primary} />
            )}
          />
          <Divider style={{ marginLeft: 56 }} />
          <List.Item
            title="Start Time"
            description={formatTime(plan.start_time)}
            left={(props) => (
              <List.Icon {...props} icon="clock-outline" color={theme.colors.primary} />
            )}
          />
          <Divider style={{ marginLeft: 56 }} />
          <List.Item
            title="Duration"
            description={`${plan.duration_minutes} minutes`}
            left={(props) => (
              <List.Icon {...props} icon="timer-outline" color={theme.colors.primary} />
            )}
          />
        </Surface>

        <Surface style={styles.locationCard} elevation={1}>
          <List.Item
            title={plan.location.name}
            description={[plan.location.address, plan.location.city].filter(Boolean).join('\n')}
            descriptionNumberOfLines={3}
            left={(props) => (
              <List.Icon {...props} icon="map-marker" color={theme.colors.primary} />
            )}
            right={(props) => (
              <List.Icon {...props} icon="chevron-right" />
            )}
            onPress={openMaps}
            style={styles.locationListItem}
          />
        </Surface>

        {plan.notes && (
          <Surface style={styles.notesCard} elevation={1}>
            <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant, marginBottom: 8 }}>
              Notes
            </Text>
            <Text variant="bodyMedium">{plan.notes}</Text>
          </Surface>
        )}
      </ScrollView>

      {canStartWork && (
        <Surface style={[styles.footer, { borderTopColor: theme.colors.outlineVariant }]} elevation={2}>
          {renderFooterButton()}
        </Surface>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 120,
  },
  section: {
    marginBottom: 24,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  reportCompletedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  projectName: {
    fontWeight: 'bold',
    marginBottom: 8,
  },
  infoCard: {
    borderRadius: 16,
    marginBottom: 16,
    overflow: 'hidden',
  },
  locationCard: {
    borderRadius: 16,
    marginBottom: 16,
    overflow: 'hidden',
  },
  locationListItem: {
    paddingVertical: 8,
  },
  notesCard: {
    borderRadius: 16,
    padding: 16,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 20,
    paddingBottom: 34,
    borderTopWidth: 1,
  },
  addReportButton: {
    borderRadius: 12,
  },
  addReportButtonContent: {
    paddingVertical: 8,
  },
});
