// app.config.js - Dynamic Expo configuration
// Set APP_ENV to switch environments: development | staging | production
// Example: APP_ENV=production npx expo start

const APP_ENV = process.env.APP_ENV || 'development';

export default ({ config }) => ({
  ...config,
  extra: {
    ...config.extra,
    environment: APP_ENV,
  },
});
