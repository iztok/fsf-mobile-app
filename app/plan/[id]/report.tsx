import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Image,
  Pressable,
} from 'react-native';
import {
  Text,
  Surface,
  TextInput,
  Button,
  List,
  Divider,
  useTheme,
  IconButton,
  ActivityIndicator,
} from 'react-native-paper';
import { router, useLocalSearchParams } from 'expo-router';
import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { api } from '@/services/api';
import { AxiosError } from 'axios';
import { ApiError, Geolocation } from '@/types';

interface SelectedImage {
  uri: string;
  uploading?: boolean;
  uploaded?: boolean;
  error?: boolean;
}

export default function ReportFormScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();

  const [startedAt, setStartedAt] = useState(new Date());
  const [completedAt, setCompletedAt] = useState(new Date());
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  // Geolocation state
  const [geolocation, setGeolocation] = useState<Geolocation | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  // Images state
  const [images, setImages] = useState<SelectedImage[]>([]);

  // Request location on mount
  useEffect(() => {
    requestLocation();
  }, []);

  const requestLocation = async () => {
    setLocationLoading(true);
    setLocationError(null);

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();

      if (status !== 'granted') {
        setLocationError('Location permission denied');
        setLocationLoading(false);
        return;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      setGeolocation({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        accuracy: location.coords.accuracy ?? undefined,
        timestamp: new Date(location.timestamp).toISOString(),
      });
    } catch (error) {
      setLocationError('Failed to get location');
      console.error('Location error:', error);
    } finally {
      setLocationLoading(false);
    }
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (status !== 'granted') {
      Alert.alert(
        'Permission Required',
        'Please allow access to your photo library to add images.'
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
      const newImages = result.assets.map((asset) => ({
        uri: asset.uri,
      }));
      setImages((prev) => [...prev, ...newImages]);
    }
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();

    if (status !== 'granted') {
      Alert.alert(
        'Permission Required',
        'Please allow access to your camera to take photos.'
      );
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });

    if (!result.canceled && result.assets.length > 0) {
      setImages((prev) => [...prev, { uri: result.assets[0].uri }]);
    }
  };

  const removeImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const formatDateTime = (date: Date): string => {
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  const toISOString = (date: Date): string => {
    return date.toISOString();
  };

  const openStartPicker = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: startedAt,
        mode: 'date',
        onChange: (_, selectedDate) => {
          if (selectedDate) {
            DateTimePickerAndroid.open({
              value: selectedDate,
              mode: 'time',
              onChange: (_, selectedTime) => {
                if (selectedTime) {
                  setStartedAt(selectedTime);
                }
              },
            });
          }
        },
      });
    } else {
      setShowStartPicker(true);
    }
  };

  const openEndPicker = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: completedAt,
        mode: 'date',
        onChange: (_, selectedDate) => {
          if (selectedDate) {
            DateTimePickerAndroid.open({
              value: selectedDate,
              mode: 'time',
              onChange: (_, selectedTime) => {
                if (selectedTime) {
                  setCompletedAt(selectedTime);
                }
              },
            });
          }
        },
      });
    } else {
      setShowEndPicker(true);
    }
  };

  const handleSubmit = async () => {
    if (!id) return;

    if (completedAt <= startedAt) {
      Alert.alert('Invalid Time', 'End time must be after start time');
      return;
    }

    setIsSubmitting(true);
    try {
      // Create the report with geolocation
      const report = await api.createReport(id, {
        started_at: toISOString(startedAt),
        completed_at: toISOString(completedAt),
        notes: notes.trim() || undefined,
        geolocation: geolocation ?? undefined,
      });

      // Upload images if any
      if (images.length > 0) {
        const uploadPromises = images.map(async (image, index) => {
          try {
            setImages((prev) =>
              prev.map((img, i) =>
                i === index ? { ...img, uploading: true } : img
              )
            );
            await api.uploadReportImage(report.id, image.uri);
            setImages((prev) =>
              prev.map((img, i) =>
                i === index ? { ...img, uploading: false, uploaded: true } : img
              )
            );
          } catch (error) {
            console.error('Image upload error:', error);
            setImages((prev) =>
              prev.map((img, i) =>
                i === index ? { ...img, uploading: false, error: true } : img
              )
            );
          }
        });

        await Promise.all(uploadPromises);
      }

      Alert.alert('Success', 'Report submitted successfully', [
        {
          text: 'OK',
          onPress: () => router.back(),
        },
      ]);
    } catch (error) {
      const axiosError = error as AxiosError<ApiError>;
      const message =
        axiosError.response?.data?.message ||
        'Failed to submit report. Please try again.';
      Alert.alert('Error', message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const durationMinutes = Math.round(
    (completedAt.getTime() - startedAt.getTime()) / 60000
  );

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.content}>
        <Text
          variant="labelLarge"
          style={[styles.sectionTitle, { color: theme.colors.onSurfaceVariant }]}
        >
          TIME TRACKING
        </Text>

        <Surface style={styles.card} elevation={1}>
          <List.Item
            title="Started"
            description={formatDateTime(startedAt)}
            descriptionStyle={{ color: theme.colors.primary, fontWeight: '500' }}
            left={(props) => (
              <List.Icon {...props} icon="play-circle" color="#059669" />
            )}
            right={(props) => <List.Icon {...props} icon="chevron-right" />}
            onPress={openStartPicker}
          />
          <Divider style={{ marginLeft: 56 }} />
          <List.Item
            title="Completed"
            description={formatDateTime(completedAt)}
            descriptionStyle={{ color: theme.colors.primary, fontWeight: '500' }}
            left={(props) => (
              <List.Icon {...props} icon="stop-circle" color="#EF4444" />
            )}
            right={(props) => <List.Icon {...props} icon="chevron-right" />}
            onPress={openEndPicker}
          />
          <Divider style={{ marginLeft: 56 }} />
          <List.Item
            title="Duration"
            description={durationMinutes > 0 ? `${durationMinutes} minutes` : 'Invalid'}
            descriptionStyle={{
              color: durationMinutes > 0 ? theme.colors.onSurface : theme.colors.error,
              fontWeight: '600',
            }}
            left={(props) => (
              <List.Icon
                {...props}
                icon="timer-outline"
                color={theme.colors.primary}
              />
            )}
          />
        </Surface>

        {/* iOS DateTimePicker - rendered inline */}
        {Platform.OS === 'ios' && showStartPicker && (
          <Surface style={styles.pickerCard} elevation={1}>
            <View style={styles.pickerHeader}>
              <Text variant="labelMedium">Select Start Time</Text>
              <Button mode="text" onPress={() => setShowStartPicker(false)}>
                Done
              </Button>
            </View>
            <DateTimePicker
              value={startedAt}
              mode="datetime"
              display="spinner"
              onChange={(_, date) => {
                if (date) setStartedAt(date);
              }}
            />
          </Surface>
        )}

        {Platform.OS === 'ios' && showEndPicker && (
          <Surface style={styles.pickerCard} elevation={1}>
            <View style={styles.pickerHeader}>
              <Text variant="labelMedium">Select End Time</Text>
              <Button mode="text" onPress={() => setShowEndPicker(false)}>
                Done
              </Button>
            </View>
            <DateTimePicker
              value={completedAt}
              mode="datetime"
              display="spinner"
              onChange={(_, date) => {
                if (date) setCompletedAt(date);
              }}
            />
          </Surface>
        )}

        {/* Geolocation Section */}
        <Text
          variant="labelLarge"
          style={[
            styles.sectionTitle,
            { color: theme.colors.onSurfaceVariant, marginTop: 24 },
          ]}
        >
          LOCATION
        </Text>

        <Surface style={styles.card} elevation={1}>
          <List.Item
            title="Your Location"
            description={
              locationLoading
                ? 'Getting location...'
                : locationError
                  ? locationError
                  : geolocation
                    ? `${geolocation.latitude.toFixed(6)}, ${geolocation.longitude.toFixed(6)}`
                    : 'Location not available'
            }
            descriptionStyle={{
              color: locationError
                ? theme.colors.error
                : geolocation
                  ? theme.colors.primary
                  : theme.colors.onSurfaceVariant,
            }}
            left={(props) =>
              locationLoading ? (
                <View style={{ marginLeft: 16, justifyContent: 'center' }}>
                  <ActivityIndicator size={24} />
                </View>
              ) : (
                <List.Icon
                  {...props}
                  icon="map-marker"
                  color={
                    geolocation
                      ? '#059669'
                      : locationError
                        ? theme.colors.error
                        : theme.colors.onSurfaceVariant
                  }
                />
              )
            }
            right={() =>
              !locationLoading && (
                <IconButton
                  icon="refresh"
                  onPress={requestLocation}
                  size={20}
                />
              )
            }
          />
          {geolocation?.accuracy && (
            <>
              <Divider style={{ marginLeft: 56 }} />
              <List.Item
                title="Accuracy"
                description={`± ${Math.round(geolocation.accuracy)} meters`}
                left={(props) => (
                  <List.Icon
                    {...props}
                    icon="crosshairs-gps"
                    color={theme.colors.onSurfaceVariant}
                  />
                )}
              />
            </>
          )}
        </Surface>

        {/* Images Section */}
        <Text
          variant="labelLarge"
          style={[
            styles.sectionTitle,
            { color: theme.colors.onSurfaceVariant, marginTop: 24 },
          ]}
        >
          PHOTOS
        </Text>

        <Surface style={styles.card} elevation={1}>
          <View style={styles.imageButtonsRow}>
            <Button
              mode="outlined"
              icon="camera"
              onPress={takePhoto}
              style={styles.imageButton}
            >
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

          {images.length > 0 && (
            <View style={styles.imagesGrid}>
              {images.map((image, index) => (
                <View key={index} style={styles.imageWrapper}>
                  <Image source={{ uri: image.uri }} style={styles.imageThumb} />
                  {image.uploading && (
                    <View style={styles.imageOverlay}>
                      <ActivityIndicator color="#fff" />
                    </View>
                  )}
                  {image.uploaded && (
                    <View style={[styles.imageOverlay, styles.imageSuccess]}>
                      <IconButton icon="check" iconColor="#fff" size={20} />
                    </View>
                  )}
                  {image.error && (
                    <View style={[styles.imageOverlay, styles.imageError]}>
                      <IconButton icon="alert" iconColor="#fff" size={20} />
                    </View>
                  )}
                  {!image.uploading && !isSubmitting && (
                    <Pressable
                      style={styles.removeButton}
                      onPress={() => removeImage(index)}
                    >
                      <IconButton
                        icon="close"
                        iconColor="#fff"
                        size={14}
                        style={styles.removeIcon}
                      />
                    </Pressable>
                  )}
                </View>
              ))}
            </View>
          )}

          {images.length === 0 && (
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

        {/* Notes Section */}
        <Text
          variant="labelLarge"
          style={[
            styles.sectionTitle,
            { color: theme.colors.onSurfaceVariant, marginTop: 24 },
          ]}
        >
          NOTES
        </Text>

        <Surface style={styles.notesCard} elevation={1}>
          <TextInput
            mode="flat"
            placeholder="Add any notes about the work completed..."
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={4}
            style={styles.notesInput}
            underlineColor="transparent"
            activeUnderlineColor="transparent"
          />
        </Surface>
      </ScrollView>

      <Surface
        style={[styles.footer, { borderTopColor: theme.colors.outlineVariant }]}
        elevation={2}
      >
        <Button
          mode="text"
          onPress={() => router.back()}
          disabled={isSubmitting}
          style={styles.cancelButton}
          contentStyle={styles.buttonContent}
        >
          Cancel
        </Button>

        <Button
          mode="contained"
          onPress={handleSubmit}
          loading={isSubmitting}
          disabled={isSubmitting || durationMinutes <= 0}
          icon="check-circle"
          style={styles.submitButton}
          contentStyle={styles.buttonContent}
        >
          Submit Report
        </Button>
      </Surface>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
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
  pickerCard: {
    borderRadius: 16,
    marginTop: 12,
    overflow: 'hidden',
  },
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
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
    flexDirection: 'row',
    gap: 12,
    padding: 20,
    paddingBottom: 34,
    borderTopWidth: 1,
  },
  cancelButton: {
    flex: 1,
    borderRadius: 12,
  },
  submitButton: {
    flex: 2,
    borderRadius: 12,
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
  imageOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageSuccess: {
    backgroundColor: 'rgba(5, 150, 105, 0.7)',
  },
  imageError: {
    backgroundColor: 'rgba(239, 68, 68, 0.7)',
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
