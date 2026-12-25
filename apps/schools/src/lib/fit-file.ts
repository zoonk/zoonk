import { MAX_WORK_FILE_BYTES } from "@zoonk/core/schools/work/work-file-names";
import { shrinkPhoto } from "@zoonk/learner-web/lib/goals/shrink-photo";

/**
 * A photo drawn again smaller, and anything else as it is. Null for what one request can't carry even so, which is
 * refused before our own server could say why.
 */
export async function fitFile(file: File): Promise<File | null> {
  const fitted = await shrinkPhoto(file);
  return fitted.size > MAX_WORK_FILE_BYTES ? null : fitted;
}
