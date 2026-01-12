import React, { useCallback, useState } from 'react';
import { View, FlatList, StyleSheet, RefreshControl } from 'react-native';
import { Text, Card, Chip, ActivityIndicator, useTheme, Surface } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { api } from '@/services/api';
import { Plan } from '@/types';
import { StatusColors, StatusLabels } from '@/constants/theme';

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function formatTime(timeString: string | null): string {
  if (!timeString) return '';
  const [hours, minutes] = timeString.split(':');
  const date = new Date();
  date.setHours(parseInt(hours, 10), parseInt(minutes, 10));
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function PlanCard({ plan }: { plan: Plan }) {
  const theme = useTheme();
  const statusStyle = StatusColors[plan.status] || StatusColors.pending;

  return (
    <Card
      style={styles.card}
      mode="elevated"
      onPress={() => router.push(`/plan/${plan.id}`)}
    >
      <Card.Content style={styles.cardContent}>
        <View style={styles.cardHeader}>
          <View style={styles.dateTime}>
            <Text variant="labelLarge" style={{ fontWeight: '600' }}>
              {formatDate(plan.planned_date)}
            </Text>
            {plan.start_time && (
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {formatTime(plan.start_time)}
              </Text>
            )}
          </View>
          <Chip
            compact
            style={{ backgroundColor: statusStyle.background }}
            textStyle={{ color: statusStyle.text, fontSize: 12, fontWeight: '600' }}
          >
            {StatusLabels[plan.status]}
          </Chip>
        </View>

        <Text variant="titleMedium" style={styles.projectName}>
          {plan.project.name}
        </Text>

        <View style={styles.locationRow}>
          <MaterialCommunityIcons
            name="map-marker"
            size={16}
            color={theme.colors.onSurfaceVariant}
          />
          <Text
            variant="bodyMedium"
            numberOfLines={1}
            style={{ color: theme.colors.onSurfaceVariant, flex: 1 }}
          >
            {plan.location.name}
            {plan.location.city && ` - ${plan.location.city}`}
          </Text>
        </View>

        <View style={styles.cardFooter}>
          <View style={styles.durationRow}>
            <MaterialCommunityIcons
              name="clock-outline"
              size={14}
              color={theme.colors.onSurfaceVariant}
            />
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {plan.duration_minutes} min
            </Text>
          </View>
          {plan.has_report && (
            <View style={styles.reportBadge}>
              <MaterialCommunityIcons name="check-circle" size={14} color="#059669" />
              <Text variant="bodySmall" style={{ color: '#059669', fontWeight: '500' }}>
                Report submitted
              </Text>
            </View>
          )}
        </View>
      </Card.Content>
    </Card>
  );
}

export default function PlansScreen() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const theme = useTheme();

  const fetchPlans = useCallback(async (showLoader = true) => {
    if (showLoader) setIsLoading(true);
    try {
      const data = await api.getPlans();
      setPlans(data);
    } catch (error) {
      console.error('Failed to fetch plans:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchPlans();
    }, [fetchPlans])
  );

  const handleRefresh = () => {
    setIsRefreshing(true);
    fetchPlans(false);
  };

  if (isLoading) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Surface style={styles.header} elevation={0}>
        <Text variant="headlineMedium" style={{ fontWeight: 'bold' }}>
          My Plans
        </Text>
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {plans.length} {plans.length === 1 ? 'plan' : 'plans'} assigned
        </Text>
      </Surface>

      <FlatList
        data={plans}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <PlanCard plan={item} />}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={theme.colors.primary}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <MaterialCommunityIcons
              name="calendar-blank"
              size={64}
              color={theme.colors.onSurfaceVariant}
            />
            <Text variant="titleMedium" style={{ marginTop: 16 }}>
              No plans assigned
            </Text>
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              Pull down to refresh
            </Text>
          </View>
        }
      />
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
  header: {
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 16,
    backgroundColor: 'transparent',
  },
  listContent: {
    padding: 16,
    paddingTop: 8,
  },
  card: {
    marginBottom: 12,
    borderRadius: 16,
  },
  cardContent: {
    gap: 8,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  dateTime: {
    gap: 2,
  },
  projectName: {
    fontWeight: '600',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  durationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  reportBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  emptyState: {
    alignItems: 'center',
    paddingTop: 80,
    gap: 8,
  },
});
