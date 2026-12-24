import { readPhoto, seePhotoToRead } from "@zoonk/core/schools/writing/read-photo";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";

/** Turns a photo of a student's page into words they can correct, when the school lets it. */
export const POST = appPostRoute("photoTextRoute", async (request) => {
  const sent = seePhotoToRead.input.safeParse(await readJsonBody(request));
  return { text: sent.success ? await readPhoto(sent.data) : null };
});
