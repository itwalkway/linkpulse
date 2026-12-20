import type { User } from "@supabase/supabase-js";

export type AdminCandidateUser = Pick<
  User,
  "email" | "email_confirmed_at"
> | null;

/**
 * Pure check for whether an authenticated, email-confirmed Supabase user
 * matches the server-only ADMIN_BYPASS_EMAILS allowlist.
 */
export function isAdminBypassUser(
  user: AdminCandidateUser,
  rawEmailsEnv: string | undefined = process.env.ADMIN_BYPASS_EMAILS
): boolean {
  if (typeof window !== "undefined") {
    throw new Error("isAdminBypassUser must only be called on the server.");
  }

  if (!user || !user.email || !user.email_confirmed_at) {
    return false;
  }

  if (!rawEmailsEnv) {
    return false;
  }

  const allowedEmails = rawEmailsEnv
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  if (allowedEmails.length === 0) {
    return false;
  }

  const normalizedUserEmail = user.email.trim().toLowerCase();
  return allowedEmails.includes(normalizedUserEmail);
}
