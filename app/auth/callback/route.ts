import { NextRequest, NextResponse } from "next/server";
import { claimAnonymousChannel } from "@/src/lib/channels/claim";
import { createSupabaseServerClient } from "@/src/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const claimId = searchParams.get("claim");
  const claimToken = searchParams.get("t");
  const next = searchParams.get("next") ?? "/dashboard";

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      if (claimId && claimToken) {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          try {
            await claimAnonymousChannel({
              channelId: claimId,
              token: claimToken,
              userId: user.id,
            });
            return NextResponse.redirect(
              `${origin}/dashboard/channels/${claimId}`
            );
          } catch {
            // Fall through to dashboard if claim fails or was already claimed
          }
        }
      }
      const safeNext = next.startsWith("/") ? next : "/dashboard";
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
  }

  return NextResponse.redirect(`${origin}/auth/login`);
}
