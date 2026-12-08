import { AuthForm } from '@/components/AuthForm';
import { getSupabaseEnv } from '@/lib/supabase/env';

export default function SignupPage() {
  const env = getSupabaseEnv();

  return (
    <AuthForm
      mode="signup"
      isSupabaseConfigured={env.isConfigured}
      redirectTo="/onboarding"
    />
  );
}
