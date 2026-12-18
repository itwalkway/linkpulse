import { verifyTokenHash } from "@/src/lib/security/tokens";
import { getSupabaseAdmin } from "@/src/lib/supabase/admin";

export class ClaimChannelError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "ClaimChannelError";
    this.status = status;
  }
}

export async function claimAnonymousChannel(params: {
  channelId: string;
  token: string;
  userId: string;
}): Promise<{ channelId: string }> {
  const supabase = getSupabaseAdmin();

  const { data: channel, error } = await supabase
    .from("channels")
    .select("id, owner_id, is_anonymous_trial, claim_token_hash")
    .eq("id", params.channelId)
    .maybeSingle();

  if (error || !channel) {
    throw new ClaimChannelError("Channel not found.", 404);
  }

  if (channel.owner_id === params.userId) {
    return { channelId: channel.id as string };
  }

  if (channel.owner_id !== null || !channel.is_anonymous_trial) {
    throw new ClaimChannelError(
      "This channel scan has already been claimed.",
      409
    );
  }

  if (
    !channel.claim_token_hash ||
    !verifyTokenHash(params.token, channel.claim_token_hash as string)
  ) {
    throw new ClaimChannelError("Invalid claim token.", 403);
  }

  const { error: updateErr } = await supabase
    .from("channels")
    .update({
      owner_id: params.userId,
      is_anonymous_trial: false,
      claim_token_hash: null,
    })
    .eq("id", params.channelId)
    .is("owner_id", null);

  if (updateErr) {
    throw new ClaimChannelError("Failed to claim channel.", 500);
  }

  return { channelId: params.channelId };
}
