import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Image,
  Pressable,
  AppState,
  AppStateStatus,
} from 'react-native';
import {
  Text,
  Surface,
  TextInput,
  Button,
  IconButton,
  ActivityIndicator,
  useTheme,
  Chip,
} from 'react-native-paper';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { workSessionService } from '@/services/work-session';
import { syncService } from '@/services/sync';
import { backgroundTimerService } from '@/services/background-timer';
import { api } from '@/services/api';
import { WorkSession, Geolocation } from '@/types';
import { AxiosError } from 'axios';

export default function WorkSessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();

  const [session, setSession] = useState<WorkSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [geolocation, setGeolocation] = useState<Geolocation | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);

  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Load session on mount
  useEffect(() => {
    const init = async () => {
      setIsLoading(true);
      try {
        const activeSession = await workSessionService.getActiveSession();

        if (!activeSession || activeSession.planId !== id) {
          Alert.alert('Error', 'No active work session found.');
          router.back();
          return;
        }

        setSession(activeSession);
        setNotes(activeSession.reportDraft.notes);
        setGeolocation(activeSession.reportDraft.geolocation);

        const totalSeconds =
          workSessionService.calculateTotalWorkSeconds(activeSession);
        setElapsedSeconds(totalSeconds);
      } catch (error) {
        console.error('Failed to load session:', error);
        Alert.alert('Error', 'Failed to load work session.');
        router.back();
      } finally {
        setIsLoading(false);
      }
    };

    init();
    requestLocation();

    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [id]);

  // Handle app state changes (background/foreground)
  useEffect(() => {
    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (nextAppState === 'active' && session) {
        const totalSeconds = workSessionService.calculateTotalWorkSeconds(session);
        setElapsedSeconds(totalSeconds);
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
  }, [session]);

  // Timer interval
  useEffect(() => {
    if (session && !session.isPaused) {
      timerIntervalRef.current = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    }

    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [session]);

  const requestLocation = async () => {
    setLocationLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocationLoading(false);
        return;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const geo: Geolocation = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        accuracy: location.coords.accuracy ?? undefined,
        timestamp: new Date(location.timestamp).toISOString(),
      };

      setGeolocation(geo);
      await workSessionService.setGeolocation(geo);
    } catch (error) {
      console.error('Location error:', error);
    } finally {
      setLocationLoading(false);
    }
  };

  // Auto-save notes with debounce
  const handleNotesChange = (text: string) => {
    setNotes(text);

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = setTimeout(async () => {
      setIsSaving(true);
      try {
        await workSessionService.updateReportDraft({ notes: text });
      } finally {
        setIsSaving(false);
      }
    }, 1000);
  };

  const handlePauseResume = async () => {
    if (!session) return;

    try {
      if (session.isPaused) {
        const newLog = await workSessionService.resumeSession();
        if (newLog) {
          syncService.syncTimeLog(newLog);
        }
        await backgroundTimerService.resumeNotification(session.projectName);
      } else {
        const endedLog = await workSessionService.pauseSession();
        if (endedLog) {
          syncService.syncTimeLog(endedLog);
        }
        const duration = workSessionService.formatDuration(elapsedSeconds);
        await backgroundTimerService.showPausedNotification(
          session.projectName,
          duration
        );
      }

      // Reload session to get updated state
      const updatedSession = await workSessionService.getActiveSession();
      setSession(updatedSession);
    } catch (error) {
      console.error('Pause/Resume error:', error);
      Alert.alert('Error', 'Failed to pause/resume work.');
    }
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Permission Required',
        'Please allow access to your photo library.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      quality: 0.8,
      selectionLimit: 10,
    });

    if (!result.canceled && result.assets.length > 0) {
      for (const asset of result.assets) {
        await workSessionService.addImageUri(asset.uri);
      }
      const updatedSession = await workSessionService.getActiveSession();
      setSession(updatedSession);
    }
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'Please allow access to your camera.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });

    if (!result.canceled && result.assets.length > 0) {
      await workSessionService.addImageUri(result.assets[0].uri);
      const updatedSession = await workSessionService.getActiveSession();
      setSession(updatedSession);
    }
  };

  const removeImage = async (uri: string) => {
    await workSessionService.removeImageUri(uri);
    const updatedSession = await workSessionService.getActiveSession();
    setSession(updatedSession);
  };

  const handleComplete = async () => {
    if (!session || !id) return;

    Alert.alert(
      'Complete Work',
      'Are you sure you want to complete this work session and submit the report?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Complete', onPress: completeWork },
      ]
    );
  };

  const completeWork = async () => {
    if (!session || !id) return;

    setIsCompleting(true);
    try {
      // 1. End current time log if running
      const endedLog = await workSessionService.endCurrentTimeLog();
      if (endedLog) {
        await syncService.syncTimeLog(endedLog);
      }

      // 2. Sync all pending time logs
      await syncService.syncPendingTimeLogs();

      // 3. Get all time log IDs
      const timeLogs = await workSessionService.getAllTimeLogs();
      const timeLogIds = timeLogs.map((log) => log.id);

      // 4. Create report with time logs
      const report = await api.createReport(id, {
        notes: notes.trim() || undefined,
        geolocation: geolocation ?? undefined,
        time_log_ids: timeLogIds,
      });

      // 5. Upload images
      const imageUris = session.reportDraft.imageUris;
      for (const uri of imageUris) {
        try {
          await api.uploadReportImage(report.id, uri);
        } catch (error) {
          console.error('Failed to upload image:', error);
        }
      }

      // 6. Stop notification
      await backgroundTimerService.stopNotification();

      // 7. Clear session
      await workSessionService.clearSession();

      Alert.alert('Success', 'Report submitted successfully!', [
        { text: 'OK', onPress: () => router.replace(`/plan/${id}`) },
      ]);
    } catch (error) {
      const axiosError = error as AxiosError<{ message: string }>;
      const message =
        axiosError.response?.data?.message ||
        'Failed to complete work. Please try again.';
      Alert.alert('Error', message);
    } finally {
      setIsCompleting(false);
    }
  };

  const formatDuration = (seconds: number): string => {
    return workSessionService.formatDuration(seconds);
  };

  const handleCancel = () => {
    Alert.alert(
      'Cancel Work Session',
      'Are you sure you want to cancel? All tracked time and data for this session will be deleted.',
      [
        { text: 'Keep Working', style: 'cancel' },
        { text: 'Cancel Session', style: 'destructive', onPress: cancelWork },
      ]
    );
  };

  const cancelWork = async () => {
    if (!session) return;

    setIsCancelling(true);
    try {
      // Stop background notification and its update interval first
      await backgroundTimerService.stopNotification();

      // Small delay to let any pending DB operations complete
      await new Promise((resolve) => setTimeout(resolve, 100));

      // Clear all local session data
      await workSessionService.clearSession();

      // Navigate to home screen
      router.replace('/');
    } catch (error) {
      console.error('Cancel error:', error);
      // Even if there's an error, try to navigate away
      // The session data might be partially cleared
      router.replace('/');
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (!session) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <Text>No active session</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* Timer Header */}
      <Surface style={styles.timerHeader} elevation={2}>
        <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {session.projectName}
        </Text>
        <Text
          variant="displayMedium"
          style={[
            styles.timerText,
            { color: session.isPaused ? theme.colors.onSurfaceVariant : theme.colors.primary },
          ]}
        >
          {formatDuration(elapsedSeconds)}
        </Text>
        <View style={styles.timerActions}>
          <Button
            mode={session.isPaused ? 'contained' : 'outlined'}
            icon={session.isPaused ? 'play' : 'pause'}
            onPress={handlePauseResume}
            style={styles.pauseButton}
          >
            {session.isPaused ? 'Resume' : 'Pause'}
          </Button>
          {session.isPaused && (
            <Chip icon="pause-circle" style={styles.pausedChip}>
              Paused
            </Chip>
          )}
        </View>
        {isSaving && (
          <View style={styles.savingIndicator}>
            <ActivityIndicator size="small" />
            <Text variant="labelSmall" style={{ marginLeft: 4 }}>
              Saving...
            </Text>
          </View>
        )}
      </Surface>

      <ScrollView style={styles.scrollView} contentContainerStyle={styles.content}>
        {/* Location */}
        <Text
          variant="labelLarge"
          style={[styles.sectionTitle, { color: theme.colors.onSurfaceVariant }]}
        >
          LOCATION
        </Text>
        <Surface style={styles.card} elevation={1}>
          <View style={styles.locationRow}>
            {locationLoading ? (
              <ActivityIndicator size="small" />
            ) : (
              <IconButton
                icon="map-marker"
                iconColor={geolocation ? '#059669' : theme.colors.onSurfaceVariant}
                size={24}
              />
            )}
            <View style={styles.locationInfo}>
              <Text variant="bodyMedium">
                {geolocation
                  ? `${geolocation.latitude.toFixed(6)}, ${geolocation.longitude.toFixed(6)}`
                  : 'Location not available'}
              </Text>
              {geolocation?.accuracy && (
                <Text
                  variant="bodySmall"
                  style={{ color: theme.colors.onSurfaceVariant }}
                >
                  Accuracy: ±{Math.round(geolocation.accuracy)}m
                </Text>
              )}
            </View>
            <IconButton icon="refresh" onPress={requestLocation} size={20} />
          </View>
        </Surface>

        {/* Photos */}
        <Text
          variant="labelLarge"
          style={[styles.sectionTitle, { color: theme.colors.onSurfaceVariant, marginTop: 24 }]}
        >
          PHOTOS
        </Text>
        <Surface style={styles.card} elevation={1}>
          <View style={styles.imageButtonsRow}>
            <Button mode="outlined" icon="camera" onPress={takePhoto} style={styles.imageButton}>
              Take Photo
            </Button>
            <Button
              mode="outlined"
              icon="image-multiple"
              onPress={pickImage}
              style={styles.imageButton}
            >
              Choose Photos
            </Button>
          </View>

          {session.reportDraft.imageUris.length > 0 && (
            <View style={styles.imagesGrid}>
              {session.reportDraft.imageUris.map((uri, index) => (
                <View key={index} style={styles.imageWrapper}>
                  <Image source={{ uri }} style={styles.imageThumb} />
                  <Pressable
                    style={styles.removeButton}
                    onPress={() => removeImage(uri)}
                  >
                    <IconButton
                      icon="close"
                      iconColor="#fff"
                      size={14}
                      style={styles.removeIcon}
                    />
                  </Pressable>
                </View>
              ))}
            </View>
          )}

          {session.reportDraft.imageUris.length === 0 && (
            <View style={styles.noImagesContainer}>
              <Text
                variant="bodyMedium"
                style={{ color: theme.colors.onSurfaceVariant }}
              >
                No photos added yet
              </Text>
            </View>
          )}
        </Surface>

        {/* Notes */}
        <Text
          variant="labelLarge"
          style={[styles.sectionTitle, { color: theme.colors.onSurfaceVariant, marginTop: 24 }]}
        >
          NOTES
        </Text>
        <Surface style={styles.notesCard} elevation={1}>
          <TextInput
            mode="flat"
            placeholder="Add notes about the work..."
            value={notes}
            onChangeText={handleNotesChange}
            multiline
            numberOfLines={4}
            style={styles.notesInput}
            underlineColor="transparent"
            activeUnderlineColor="transparent"
          />
        </Surface>
      </ScrollView>

      {/* Footer */}
      <Surface
        style={[styles.footer, { borderTopColor: theme.colors.outlineVariant }]}
        elevation={2}
      >
        <View style={styles.footerButtons}>
          <Button
            mode="outlined"
            onPress={handleCancel}
            loading={isCancelling}
            disabled={isCompleting || isCancelling}
            icon="close-circle-outline"
            style={styles.cancelButton}
            contentStyle={styles.buttonContent}
            textColor={theme.colors.error}
          >
            Cancel
          </Button>
          <Button
            mode="contained"
            onPress={handleComplete}
            loading={isCompleting}
            disabled={isCompleting || isCancelling}
            icon="check-circle"
            style={styles.completeButton}
            contentStyle={styles.buttonContent}
          >
            Complete Work
          </Button>
        </View>
      </Surface>
    </KeyboardAvoidingView>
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
  timerHeader: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 20,
  },
  timerText: {
    fontWeight: 'bold',
    fontVariant: ['tabular-nums'],
    marginVertical: 8,
  },
  timerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
  },
  pauseButton: {
    borderRadius: 20,
  },
  pausedChip: {
    backgroundColor: '#FEF3C7',
  },
  savingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    opacity: 0.7,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 120,
  },
  sectionTitle: {
    marginBottom: 12,
    letterSpacing: 0.5,
  },
  card: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
  },
  locationInfo: {
    flex: 1,
  },
  notesCard: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  notesInput: {
    backgroundColor: 'transparent',
    minHeight: 120,
  },
  footer: {
    padding: 20,
    paddingBottom: 34,
    borderTopWidth: 1,
  },
  footerButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  cancelButton: {
    borderRadius: 12,
    flex: 1,
  },
  completeButton: {
    borderRadius: 12,
    flex: 2,
  },
  buttonContent: {
    paddingVertical: 8,
  },
  imageButtonsRow: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
  },
  imageButton: {
    flex: 1,
    borderRadius: 12,
  },
  imagesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 12,
    paddingTop: 0,
    gap: 8,
  },
  imageWrapper: {
    position: 'relative',
    width: 80,
    height: 80,
    borderRadius: 8,
    overflow: 'hidden',
  },
  imageThumb: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
  },
  removeButton: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: 12,
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeIcon: {
    margin: 0,
  },
  noImagesContainer: {
    padding: 24,
    alignItems: 'center',
  },
});
