import { createClient } from "@supabase/supabase-js";

import { mentooAuthPersistStorage } from "@/integrations/supabase/auth-persist-storage";
import type { Database } from "@/integrations/supabase/types";

// Same project credentials as the Lovable-generated client (browser anon key only).
const SUPABASE_URL = "https://tgayaphrdbpjcwhzxgfk.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_8S46_Fa9-WljnB7fBGUvrQ_jTS4BuNE";

/**
 * Browser Supabase client with durable auth session in localStorage.
 * Prefer this over the generated client so login survives page reload.
 */
export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: mentooAuthPersistStorage(),
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
