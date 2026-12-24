import { getString } from "@zoonk/utils/json";
import { API_URL } from "@zoonk/utils/url";
import { signIn } from "../../../../scripts/verify/sign-in.mts";

/**
 * Starts the lesson's writing the way the learner's own start does: signed in as them, through the
 * running API's POST, so the run is real and the page follows it.
 */
export async function startPersonaWriting({
  email,
  lessonId,
}: {
  email: string;
  lessonId: string;
}): Promise<string> {
  if (!process.env.MAILBOX_URL) {
    throw new Error(
      "Run it as pnpm dev:persona, which names the local API and mailbox to sign in with.",
    );
  }

  const { storageState } = await signIn({
    app: "api",
    baseUrl: API_URL,
    checkout: process.cwd(),
    email,
  }).catch((error: unknown) => {
    throw new Error(
      `Couldn't sign in as ${email} on ${API_URL} to start the lesson's writing. Start the apps first (ZOONK_NO_AI_SPEND=hold pnpm start main api).`,
      { cause: error },
    );
  });

  const response = await fetch(new URL(`/v1/library/lessons/${lessonId}/generations`, API_URL), {
    headers: {
      cookie: storageState.cookies.map(({ name, value }) => `${name}=${value}`).join("; "),
      origin: new URL(API_URL).origin,
    },
    method: "POST",
  });

  const body: unknown = await response.json().catch(() => null);
  const generationId = getString(body, "generationId");

  if (!response.ok || !generationId) {
    throw new Error(
      `The API didn't start the lesson's writing: ${response.status} ${JSON.stringify(body)}`,
    );
  }

  return generationId;
}
