import { sql, tables } from "@zoonk/db";
import { type GuestLinkContext, moveRows } from "./move-rows";

export function mergeDailyProgress(context: GuestLinkContext) {
  return moveRows(context, {
    key: [tables.dailyProgress.date],
    table: tables.dailyProgress,
    update: sql`
      correct_answers = daily_progress.correct_answers + EXCLUDED.correct_answers,
      incorrect_answers = daily_progress.incorrect_answers + EXCLUDED.incorrect_answers,
      lessons_completed = daily_progress.lessons_completed + EXCLUDED.lessons_completed,
      brain_power_earned = daily_progress.brain_power_earned + EXCLUDED.brain_power_earned,
      time_spent_seconds = daily_progress.time_spent_seconds + EXCLUDED.time_spent_seconds,
      energy_at_end = GREATEST(daily_progress.energy_at_end, EXCLUDED.energy_at_end)`,
  });
}

export function mergeUserProgress(context: GuestLinkContext) {
  return moveRows(context, {
    key: [],
    table: tables.userProgress,
    update: sql`
      current_energy = GREATEST(user_progress.current_energy, EXCLUDED.current_energy),
      total_brain_power = user_progress.total_brain_power + EXCLUDED.total_brain_power,
      last_active_at = GREATEST(user_progress.last_active_at, EXCLUDED.last_active_at)`,
  });
}

/** Removing the guest profile first frees its unique active goal before the account takes it. */
export async function mergeLearningProfile({
  sessionId,
  takeGuestAddressForm = false,
  takeGuestTools = true,
  ...context
}: GuestLinkContext & {
  sessionId?: string;
  takeGuestAddressForm?: boolean;
  takeGuestTools?: boolean;
}) {
  const { guestUserId, transaction, userId } = context;

  // The session hook saves the sign-in's country before Better Auth links the guest, in a row
  // stamped with the session's start on both timestamps. A row still carrying that stamp holds
  // only that guess, so the guest's row replaces it and keeps the guess only when it has no
  // country. Any later write moves `updated_at`, so a row the learner changed stays, even under a
  // one-time token, which reuses an older session.
  const [sessionRow] = (
    await transaction.execute<{ home_country: string | null }>(sql`
    DELETE FROM user_learning_profiles AS profile
    USING sessions AS session
    WHERE profile.user_id = ${userId}::uuid
      AND session.id = ${sessionId ?? null}::uuid
      AND profile.created_at = session.created_at
      AND profile.updated_at = session.created_at
      AND EXISTS (SELECT 1 FROM user_learning_profiles WHERE user_id = ${guestUserId}::uuid)
    RETURNING profile.home_country
  `)
  ).rows;

  await moveRows(context, {
    key: [],
    table: tables.userLearningProfiles,
    update: sql`
      active_goal_id = COALESCE(EXCLUDED.active_goal_id, user_learning_profiles.active_goal_id),
      address_form = CASE WHEN ${takeGuestAddressForm} THEN EXCLUDED.address_form ELSE user_learning_profiles.address_form END,
      left_handed = user_learning_profiles.left_handed OR EXCLUDED.left_handed,
      share_usage_data = COALESCE(user_learning_profiles.share_usage_data, EXCLUDED.share_usage_data),
      home_country = COALESCE(user_learning_profiles.home_country, EXCLUDED.home_country),
      suggested_tools = COALESCE(NULLIF(user_learning_profiles.suggested_tools, ARRAY[]::text[]), EXCLUDED.suggested_tools),
      buddy_kind = COALESCE(user_learning_profiles.buddy_kind, EXCLUDED.buddy_kind),
      buddy_name = CASE WHEN user_learning_profiles.buddy_kind IS NOT NULL
        THEN user_learning_profiles.buddy_name ELSE EXCLUDED.buddy_name END,
      buddy_glasses = CASE WHEN user_learning_profiles.buddy_kind IS NOT NULL
        THEN user_learning_profiles.buddy_glasses ELSE EXCLUDED.buddy_glasses END,
      updated_at = clock_timestamp()`,
    values: {
      address_form: sql`CASE WHEN ${takeGuestAddressForm} THEN address_form END`,
      home_country: sql`COALESCE(home_country, ${sessionRow?.home_country ?? null})`,
      suggested_tools: sql`CASE WHEN ${takeGuestTools} THEN suggested_tools ELSE ARRAY[]::text[] END`,
    },
  });
}
