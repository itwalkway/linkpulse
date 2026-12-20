import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import { isAdminBypassUser } from "./admin-bypass";

export { isAdminBypassUser, type AdminCandidateUser } from "./admin-bypass";

/**
 * Resolves the current user solely from the server-side Supabase session
 * (supabase.auth.getUser()) and checks ADMIN_BYPASS_EMAILS.
 */
export async function isCurrentSessionAdminBypass(): Promise<boolean> {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return isAdminBypassUser(user);
  } catch {
    return false;
  }
}
