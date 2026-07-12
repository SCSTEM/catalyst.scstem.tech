const MAX_RETRIES = 5;

type SlackResponse = { ok: boolean; error?: string };

/**
 * Rate-limited Slack API helper for Worker runtime.
 * Adapted from scripts/backfill.ts — retries on 429 with Retry-After.
 */
export async function slackApi<T>(
  token: string,
  method: string,
  params: Record<string, string> = {},
): Promise<T> {
  const url = new URL(`https://slack.com/api/${method}`);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (res.status === 429) {
      const retryAfter = Number(res.headers.get("Retry-After") ?? "5");
      console.warn(
        `Rate limited on ${method}, retrying in ${retryAfter}s (attempt ${attempt + 1}/${MAX_RETRIES})`,
      );
      await new Promise((r) => setTimeout(r, retryAfter * 1000));
      continue;
    }

    if (!res.ok) {
      throw new Error(`Slack API ${method} HTTP ${res.status}`);
    }
    const data = (await res.json()) as T & SlackResponse;
    if (!data.ok) {
      throw new Error(`Slack API ${method}: ${data.error}`);
    }
    return data;
  }

  throw new Error(`Slack API ${method}: rate limited after ${MAX_RETRIES} retries`);
}

export type SlackUserProfile = {
  displayName: string;
  avatarUrl: string;
  email: string | null;
};

type SlackUserInfoResponse = {
  user: {
    id: string;
    profile: {
      display_name?: string;
      real_name?: string;
      image_72?: string;
      image_192?: string;
      email?: string;
    };
  };
};

/**
 * Fetch a single Slack user's profile via `users.info` (requires the
 * `users:read` bot scope; email needs `users:read.email`). Returns `null` on
 * any Slack error so callers can log-and-continue — a profile fetch never
 * blocks the work that discovered the user. `displayName` falls back to the
 * user id so it is never empty (an empty stored name is the signal that a row
 * still needs reconciling).
 */
export async function fetchSlackUser(
  token: string,
  userId: string,
): Promise<SlackUserProfile | null> {
  try {
    const res = await slackApi<SlackUserInfoResponse>(token, "users.info", { user: userId });
    const profile = res.user.profile;
    return {
      displayName: profile.display_name || profile.real_name || userId,
      avatarUrl: profile.image_192 || profile.image_72 || "",
      email: profile.email ?? null,
    };
  } catch (e) {
    console.error(`fetchSlackUser failed for ${userId}`, e);
    return null;
  }
}
