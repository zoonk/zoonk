import {
  deleteRemovedPictures,
  dropPictureCopies,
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

async function listOwedPageRemovalsStep() {
  "use step";
  return listOwedPageRemovals();
}

async function pageRemovalWorkflow(id: string) {
  "use workflow";

  await deleteRemovedPicturesStep(id);

  // A deleted file can be read for up to a minute, and an app asked for it then would copy it again:
  // https://vercel.com/docs/vercel-blob/using-blob-sdk#del
  await sleep("90s");
  await dropPictureCopiesStep(id);
}

export function startPageRemoval(id: string) {
  return startOnce(pageRemovalWorkflow, [id], `page-removal:${id}`);
}

export async function startOwedPageRemovals(): Promise<number> {
  const ids = await listOwedPageRemovalsStep();
  await Promise.all(ids.map((id) => startPageRemoval(id)));

  return ids.length;
}
