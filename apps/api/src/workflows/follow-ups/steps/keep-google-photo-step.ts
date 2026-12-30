import { keepGooglePhoto } from "@zoonk/core/people/pictures/keep-google-photo";

/** One picture to check. Throws while Google or our store doesn't answer, so the photo stays owed. */
export async function keepGooglePhotoStep(
  input: Parameters<typeof keepGooglePhoto>[0],
): Promise<void> {
  "use step";

  await keepGooglePhoto(input);
}
