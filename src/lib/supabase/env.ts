export interface SupabaseEnvConfig {
  url: string;
  anonKey: string;
  isConfigured: boolean;
}

export function getSupabaseEnv(): SupabaseEnvConfig {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

  const isPlaceholder =
    !url ||
    !anonKey ||
    url.includes('your-project-ref') ||
    anonKey.includes('your-supabase-anon-key');

  let isValidUrl = false;
  if (!isPlaceholder) {
    try {
      const parsed = new URL(url);
      isValidUrl = parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      isValidUrl = false;
    }
  }

  return {
    url,
    anonKey,
    isConfigured: !isPlaceholder && isValidUrl,
  };
}
