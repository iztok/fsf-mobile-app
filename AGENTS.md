# AGENTS.md

## Project Overview

This is **FSF (Field Service Field)** - an Expo/React Native mobile application for field workers to manage work plans, track time, and submit reports. Built with offline-first architecture, it supports time tracking with background notifications, photo capture, geolocation, and automatic syncing.

**Stack**: Expo 54, React 19, React Native 0.81, TypeScript, SQLite, React Native Paper (Material Design 3)

## Documentation Resources

When working on this project, **always consult the official Expo documentation**:

- **https://docs.expo.dev/llms-full.txt** - Complete Expo documentation including Expo Router
- **https://docs.expo.dev/llms-eas.txt** - EAS Build/Submit/Update documentation
- **https://docs.expo.dev/llms-sdk.txt** - Expo SDK API reference
- **https://reactnative.dev/docs/getting-started** - React Native documentation

## Essential Commands

### Development

```bash
npm run start                       # Start Expo dev server
npm run ios                         # Run on iOS simulator
npm run android                     # Run on Android emulator
npm run web                         # Run web version
npm run lint                        # Run ESLint
npx expo start --clear              # Clear cache and start
npx expo install <package>          # Install with compatible version
npx expo install --fix              # Auto-fix invalid package versions
npx expo doctor                     # Check project health
```

### EAS Workflows (CI/CD)

```bash
npm run draft                       # Publish preview update and website
npm run development-builds          # Create dev builds for testing
npm run deploy                      # Deploy to production (App Store & Play Store)
```

### Production Builds

```bash
npx eas-cli@latest build --platform ios -s       # Build & submit iOS
npx eas-cli@latest build --platform android -s   # Build & submit Android
```

## Architecture

### Project Structure

```
app/                          # Expo Router file-based routing
├── (tabs)/                   # Tab navigation group
│   ├── index.tsx             # Plans list (home)
│   ├── profile.tsx           # User profile
│   └── _layout.tsx           # Tab bar configuration
├── plan/[id]/                # Dynamic plan routes
│   ├── index.tsx             # Plan details
│   ├── work.tsx              # Active work session timer
│   └── report.tsx            # Report submission modal
├── login.tsx                 # Authentication screen
├── modal.tsx                 # Modal example
└── _layout.tsx               # Root layout (auth guard, theme)

services/                     # Business logic layer
├── api.ts                    # Axios HTTP client with auth interceptors
├── work-session.ts           # SQLite-based session state machine
├── sync.ts                   # Network-aware sync with retry logic
└── background-timer.ts       # Notification-based timer service

contexts/
└── auth-context.tsx          # Global auth state (user, worker, tokens)

types/
└── index.ts                  # All TypeScript interfaces

config/
└── index.ts                  # Environment-specific API URLs

constants/
└── theme.ts                  # React Native Paper theme config
```

### Core Services

**ApiService** (`services/api.ts`)
- Axios-based HTTP client with Bearer token auth
- Automatic token injection via interceptors
- 401 handling with token refresh/logout
- Endpoints: auth, plans, reports, time logs

**WorkSessionService** (`services/work-session.ts`)
- SQLite persistence for offline work sessions
- Session lifecycle: start → pause/resume → end
- Time logs with work/break tracking
- Report draft management (notes, images, geolocation)

**SyncService** (`services/sync.ts`)
- Network state monitoring via NetInfo
- Auto-sync when coming online
- Exponential backoff retry (max 5 attempts, up to 30s delay)
- Batch sync of unsynced time logs

**BackgroundTimerService** (`services/background-timer.ts`)
- Persistent notifications showing elapsed time
- 1-second update interval
- Graceful degradation in Expo Go (notifications unavailable)

### Data Flow

1. **Authentication**: Login → token stored in SecureStore → AuthContext updated
2. **Plans**: Fetched via API → displayed in list → tap to view details
3. **Work Session**: Start work → SQLite stores session → timer runs → pause/resume → end session
4. **Report**: Add notes/photos/location → submit via API → sync time logs
5. **Offline**: All work saved to SQLite → SyncService uploads when online

### Key Types

```typescript
Plan {
  id, planned_date, status: 'pending'|'confirmed'|'in_progress'|'completed'|'cancelled',
  location: { name, address?, city? },
  project: { name, description? },
  worker?, has_report
}

WorkSession {
  planId, projectName, locationName, startedAt,
  isPaused, timeLogs: TimeLog[], reportDraft: ReportDraft
}

TimeLog {
  id, plan_id, started_at, ended_at?, type: 'work'|'break', synced
}

ReportDraft { notes, imageUris[], geolocation? }
```

## Development Guidelines

### Code Patterns

- **TypeScript strict mode** - All new code must be typed
- **Function components with hooks** - No class components
- **Expo Router** for navigation - Use `Link`, `router`, `useLocalSearchParams`
- **React Native Paper** for UI - Material Design 3 components
- **SQLite for offline** - `expo-sqlite` for persistent local storage

### State Management

- **AuthContext** for global auth state
- **useState/useEffect** for component-local state
- **SQLite** for work session persistence (survives app restart)
- **SecureStore** for sensitive tokens

### Adding New Screens

1. Create file in `app/` following Expo Router conventions
2. Use dynamic routes with `[param]` syntax
3. Add to tab navigation in `app/(tabs)/_layout.tsx` if needed
4. Protect with auth check in `app/_layout.tsx`

### API Integration

```typescript
import { ApiService } from '@/services/api';

// All requests automatically include auth token
const plans = await ApiService.getPlans();
const plan = await ApiService.getPlan(id);
await ApiService.createReport(planId, reportData);
```

## Environment Configuration

Controlled via `APP_ENV` environment variable in `app.config.js`:

```javascript
// config/index.ts
const API_URLS = {
  development: 'https://genumidemo.eu-1.sharedwithexpose.com/api/mobile',
  staging: 'https://genumidemo.eu-1.sharedwithexpose.com/api/mobile',
  production: 'https://genumidemo.eu-1.sharedwithexpose.com/api/mobile',
};
```

## Troubleshooting

### Expo Go Limitations

If features don't work in Expo Go, create a development build:
```bash
npm run development-builds
```

Expo Go lacks: background notifications, some native modules.

### Common Issues

- **401 errors**: Token expired, app auto-redirects to login
- **Sync failures**: Check network, SyncService retries automatically
- **SQLite errors**: Run `npx expo install --fix` for version compatibility

## EAS Build Profiles

Defined in `eas.json`:
- **development**: Dev client with debugging
- **development-simulator**: iOS simulator builds
- **preview**: Internal distribution testing
- **production**: App Store/Play Store releases

## Debugging

- **DevTools**: Use Expo MCP `open_devtools` command
- **Network**: Monitor API calls in DevTools Network tab
- **SQLite**: Check local database state via console logs
- **Notifications**: Test on physical device (not Expo Go)
