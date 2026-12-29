import {
  deleteRemovedPictures,
  dropPictureCopies,
  endPageRemoval,
  listOwedPageRemovals,
} from "@zoonk/core/people/publish/page-removal";
import { sleep } from "workflow";
import { startOnce } from "../_shared/run-token";

async function deleteRemovedPicturesStep(id: string) {
  "use step";
  await deleteRemovedPictures(id);
}

async function dropPictureCopiesStep(id: string) {
  "use step";
  await dropPictureCopies(id);
}

async function endPageRemovalStep(id: string) {
  "use step";
  await endPageRemoval(id);
}

async function listOwedPageRemovalsStep() {
  "use step";
  return listOwedPageRemovals();
}

async function pageRemovalWorkflow(id: string) {
  "use workflow";

  await deleteRemovedPicturesStep(id);

  // Vercel says a deleted file can be read for a minute, but the image resizer still found some after
  // three, and made the copy we had just dropped again. So most go soon, and the rest once none can.
  await sleep("90s");
  await dropPictureCopiesStep(id);
  await sleep("10m");
  await dropPictureCopiesStep(id);
  await endPageRemovalStep(id);
}

export function startPageRemoval(id: string) {
  return startOnce(pageRemovalWorkflow, [id], `page-removal:${id}`);
}

export async function startOwedPageRemovals(): Promise<number> {
  const ids = await listOwedPageRemovalsStep();
  await Promise.all(ids.map((id) => startPageRemoval(id)));

  return ids.length;
}
