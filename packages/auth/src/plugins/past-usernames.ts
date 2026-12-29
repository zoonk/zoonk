import { db } from "@zoonk/db";
import { type BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { z } from "zod";
import { normalizeUsername } from "../username-rules";

const usernameBodySchema = z.object({ username: z.string() });

/** The database refuses these too; asking first gives the answer a taken name gets. */
async function isAnothersPastUsername({
  userId,
  username,
}: {
  userId: string | undefined;
  username: string;
}): Promise<boolean> {
  const past = await db.query.pastUsernames.findFirst({
    columns: { userId: true },
    where: { username: normalizeUsername(username) },
  });

  return past !== undefined && (!userId || past.userId !== userId);
}

const checkPastUsername = createAuthMiddleware(async (context) => {
  const body = usernameBodySchema.safeParse(context.body);

  if (!body.success) {
    return;
  }

  const session = await getSessionFromCtx(context);
  const { username } = body.data;

  if (!(await isAnothersPastUsername({ userId: session?.user.id, username }))) {
    return;
  }

  if (context.path === "/is-username-available") {
    return context.json({ available: false });
  }

  throw new APIError("BAD_REQUEST", {
    code: "USERNAME_IS_ALREADY_TAKEN",
    message: "Username is already taken. Please try another.",
  });
});

/** Nobody gets a username someone else had, so an old link or a printed code never opens a stranger. */
export function pastUsernamesPlugin() {
  return {
    hooks: {
      before: [
        {
          handler: checkPastUsername,
          matcher: (context) =>
            context.path === "/update-user" || context.path === "/is-username-available",
        },
      ],
    },
    id: "past-usernames",
  } satisfies BetterAuthPlugin;
}
