import Constants from 'expo-constants';

type Environment = 'development' | 'staging' | 'production';

interface Config {
  apiBaseUrl: string;
  environment: Environment;
}

const ENV: Environment = (Constants.expoConfig?.extra?.environment as Environment) || 'development';

const configs: Record<Environment, Config> = {
  development: {
    apiBaseUrl: 'https://genumidemo.eu-1.sharedwithexpose.com/api/mobile',
    environment: 'development',
  },
  staging: {
    apiBaseUrl: 'https://genumidemo.eu-1.sharedwithexpose.com/api/mobile',
    environment: 'staging',
  },
  production: {
    apiBaseUrl: 'https://genumidemo.eu-1.sharedwithexpose.com/api/mobile',
    environment: 'production',
  },
};

export const config: Config = configs[ENV];
