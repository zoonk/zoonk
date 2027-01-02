import { addBoardPhoto } from "@zoonk/core/schools/day/board-photos";
import { storeBoardPhoto } from "@zoonk/core/schools/day/store-board-photo";
import { appPostRoute } from "@zoonk/learner-web/lib/http/app-post-route";

/** What was on the board, from whoever taught the class. */
export const POST = appPostRoute("newBoardPhotoRoute", async (request) => {
  const { file, slot, ...sent } = Object.fromEntries(await request.formData());
  const place = addBoardPhoto.input.safeParse({ ...sent, slot: Number(slot) });

  if (!place.success || !(file instanceof File)) {
    return { status: "invalid" };
  }

  return storeBoardPhoto({
    place: place.data,
    upload: { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name },
  });
});
