import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  claimAnonymousChannel,
  ClaimChannelError,
} from "@/src/lib/channels/claim";
import { createSupabaseServerClient } from "@/src/lib/supabase/server";

const ClaimSchema = z.object({
  channelId: z.string().uuid(),
  token: z.string().min(10),
});

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = ClaimSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid channelId or token." },
      { status: 400 }
    );
  }

  try {
    const res = await claimAnonymousChannel({
      channelId: parsed.data.channelId,
      token: parsed.data.token,
      userId: user.id,
    });
    return NextResponse.json(res, { status: 200 });
  } catch (err) {
    if (err instanceof ClaimChannelError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Failed to claim channel." },
      { status: 500 }
    );
  }
}
