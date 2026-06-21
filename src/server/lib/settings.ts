import type { SettingsInput } from "@shared/schemas";
import { eq, sql } from "drizzle-orm";

import type { DB } from "../db/client";
import { settings } from "../db/schema";

const SINGLETON_ID = "default";

export type Settings = {
  mentorsChannelId: string | null;
  parentsChannelId: string | null;
  leadStudentsChannelId: string | null;
};

export async function getSettings(db: DB): Promise<Settings> {
  const [row] = await db.select().from(settings).where(eq(settings.id, SINGLETON_ID)).limit(1);
  return {
    mentorsChannelId: row?.mentorsChannelId ?? null,
    parentsChannelId: row?.parentsChannelId ?? null,
    leadStudentsChannelId: row?.leadStudentsChannelId ?? null,
  };
}

export async function setSettings(db: DB, input: SettingsInput): Promise<Settings> {
  const values = {
    mentorsChannelId: input.mentorsChannelId ?? null,
    parentsChannelId: input.parentsChannelId ?? null,
    leadStudentsChannelId: input.leadStudentsChannelId ?? null,
    updatedAt: sql`(datetime('now'))`,
  };
  await db
    .insert(settings)
    .values({ id: SINGLETON_ID, ...values })
    .onConflictDoUpdate({ target: settings.id, set: values });
  return getSettings(db);
}
