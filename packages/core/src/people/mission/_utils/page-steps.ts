import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { isGooglePicture, isUploadedPicture } from "../../_utils/uploaded-picture";
import { readAge } from "../../publish/adult-day";
import { type PageMission } from "../contract";

/** What someone's page has of what the mission asks, or null when it ended or they have no account. */
export async function readPageSteps({
  client,
  now,
  userId,
}: {
  client: Pick<TransactionClient, "query">;
  now: Date;
  userId: string;
}): Promise<PageMission["steps"] | null> {
  const user = await client.query.users.findFirst({
    columns: { image: true },
    where: { id: userId, isAnonymous: false },
    with: {
      profile: { columns: { adultOn: true, line: true, missionEndedAt: true, publishedAt: true } },
      profileRoles: { columns: { id: true }, limit: 1 },
    },
  });

  if (!user || user.profile?.missionEndedAt) {
    return null;
  }

  const { profile } = user;
  const { adultOn } = readAge({ saved: profile?.adultOn ?? null, today: now });
  const isMinor = adultOn !== null && adultOn > now;

  return [
    { isDone: user.profileRoles.length > 0, key: "work" },
    { isDone: Boolean(profile?.line), key: "line" },
    { isDone: isUploadedPicture(user.image, userId) || isGooglePicture(user.image), key: "photo" },
    ...(isMinor ? [] : [{ isDone: Boolean(profile?.publishedAt), key: "publish" as const }]),
  ];
}
