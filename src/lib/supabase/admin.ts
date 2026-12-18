import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

const AdminEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().trim().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().trim().min(20),
});

let cachedAdminClient: SupabaseClient | null = null;

/**
 * Strictly server-only Supabase admin client using SUPABASE_SERVICE_ROLE_KEY.
 * Never import this module from Client Components.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error("getSupabaseAdmin must only be called on the server.");
  }

  if (cachedAdminClient) {
    return cachedAdminClient;
  }

  const parsed = AdminEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });

  if (!parsed.success) {
    const missingFields = parsed.error.issues
      .map((i) => i.path.join("."))
      .join(", ");
    throw new Error(
      `Missing or invalid environment variable(s): ${missingFields}`
    );
  }

  cachedAdminClient = createClient(
    parsed.data.NEXT_PUBLIC_SUPABASE_URL,
    parsed.data.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );

  return cachedAdminClient;
}
