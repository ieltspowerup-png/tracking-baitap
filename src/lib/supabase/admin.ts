import { createClient } from "@supabase/supabase-js";

import { serverEnv } from "@/lib/env";

export const supabaseAdmin = createClient(serverEnv.supabaseUrl, serverEnv.supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});
