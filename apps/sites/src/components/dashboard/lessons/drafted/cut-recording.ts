import { attachPicture } from "@/lib/dashboard/attach-picture";
import { type PictureCut } from "@zoonk/core/brands/draft-asks/contract";
import { cutClip } from "@zoonk/editor/page-lesson/cut-clip";
import { takeStill } from "@zoonk/editor/recording/take-still";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";

async function cutOne({ clip, part, still }: PictureCut, file: File) {
  if (clip) {
    const cut = await cutClip({ ...clip, file, part, stillAt: still });
    return cut && { clip: cut.clip, still: cut.still.file };
  }

  const picture = await takeStill({ at: still, file });
  return picture && { clip: null, still: picture };
}

/**
 * Takes the lesson's pictures from the recording at the quality it was filmed in, and sends them.
 * One at a time, since a phone decodes one video at once. Null for one that didn't work.
 */
export async function cutRecording({
  cuts,
  file,
  onPicture,
}: {
  cuts: readonly PictureCut[];
  file: File;
  onPicture: (still: File) => void;
}): Promise<(string | null)[]> {
  const pictures: (string | null)[] = [];

  for (const cut of cuts) {
    // oxlint-disable-next-line no-await-in-loop -- One decode at a time; a screen without its picture says so in the draft.
    const { data: taken, error: uncut } = await safeAsync(() => cutOne(cut, file));

    if (uncut) {
      logWarning("A picture couldn't be taken from a lesson's recording:", uncut);
    }

    if (taken) {
      onPicture(taken.still);
    }

    // oxlint-disable-next-line no-await-in-loop -- As above.
    const { data: sent, error: unsent } = await safeAsync(async () =>
      taken ? attachPicture({ ...taken, id: crypto.randomUUID() }) : null,
    );

    if (unsent) {
      logWarning("A picture from a lesson's recording wasn't saved:", unsent);
    }

    pictures.push(sent?.status === "added" ? sent.picture.id : null);
  }

  return pictures;
}
