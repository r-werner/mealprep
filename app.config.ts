import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => {
  const baseUrl = (process.env.EXPO_PUBLIC_BASE_URL ?? '').replace(/\/$/, '');

  return {
    ...config,
    name: config.name ?? 'MaasPrep',
    slug: config.slug ?? 'maastricht-mealprep',
    experiments: {
      ...config.experiments,
      typedRoutes: true,
      ...(baseUrl ? { baseUrl } : {}),
    },
  };
};
