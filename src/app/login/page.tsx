import { AuthForm } from '@/components/AuthForm';
import { getSupabaseEnv } from '@/lib/supabase/env';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; setup?: string }>;
}) {
  const params = await searchParams;
  const env = getSupabaseEnv();

  return (
    <AuthForm
      mode="login"
      isSupabaseConfigured={env.isConfigured}
      setupReason={params.setup}
      redirectTo={params.next && params.next.startsWith('/') ? params.next : '/dashboard'}
    />
  );
}
