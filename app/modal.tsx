import { Link } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Text, Button, useTheme } from 'react-native-paper';

export default function ModalScreen() {
  const theme = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Text variant="headlineMedium" style={{ marginBottom: 16 }}>
        This is a modal
      </Text>
      <Link href="/" dismissTo asChild>
        <Button mode="text">Go to home screen</Button>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
});
