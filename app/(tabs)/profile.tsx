import React from 'react';
import { View, StyleSheet, Alert } from 'react-native';
import { Text, Surface, Avatar, Button, Divider, List, useTheme } from 'react-native-paper';
import { useAuth } from '@/contexts/auth-context';

export default function ProfileScreen() {
  const { user, worker, logout } = useAuth();
  const theme = useTheme();

  const handleLogout = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            try {
              await logout();
            } catch (error) {
              console.error('Logout error:', error);
            }
          },
        },
      ]
    );
  };

  const displayName = worker?.name || user?.name || 'Worker';
  const initials = displayName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Surface style={styles.header} elevation={0}>
        <Text variant="headlineMedium" style={{ fontWeight: 'bold' }}>
          Profile
        </Text>
      </Surface>

      <View style={styles.content}>
        <View style={styles.avatarSection}>
          <Avatar.Text
            size={100}
            label={initials}
            style={{ backgroundColor: theme.colors.primaryContainer }}
            labelStyle={{ color: theme.colors.onPrimaryContainer }}
          />
          <Text variant="headlineSmall" style={styles.name}>
            {displayName}
          </Text>
          <Text variant="bodyLarge" style={{ color: theme.colors.onSurfaceVariant }}>
            {user?.email || ''}
          </Text>
        </View>

        {worker && (
          <Surface style={styles.infoCard} elevation={1}>
            <List.Item
              title="Phone"
              description={worker.phone || 'Not provided'}
              left={(props) => <List.Icon {...props} icon="phone" />}
              titleStyle={styles.listTitle}
            />
            <Divider style={{ marginLeft: 56 }} />
            <List.Item
              title="Email"
              description={worker.email || 'Not provided'}
              left={(props) => <List.Icon {...props} icon="email" />}
              titleStyle={styles.listTitle}
            />
          </Surface>
        )}

        <Button
          mode="outlined"
          onPress={handleLogout}
          icon="logout"
          textColor={theme.colors.error}
          style={[styles.logoutButton, { borderColor: theme.colors.error }]}
          contentStyle={styles.logoutButtonContent}
        >
          Sign Out
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 16,
    backgroundColor: 'transparent',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: 32,
  },
  name: {
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 4,
  },
  infoCard: {
    borderRadius: 16,
    marginBottom: 32,
    overflow: 'hidden',
  },
  listTitle: {
    fontSize: 12,
    color: '#666',
  },
  logoutButton: {
    borderRadius: 12,
  },
  logoutButtonContent: {
    paddingVertical: 8,
  },
});
