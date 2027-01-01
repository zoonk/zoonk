import "server-only";
import {
  type CompanyLesson,
  writeCompanyLesson,
} from "@zoonk/ai/tasks/brands/write-company-lesson";
import { foundRow } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { type LessonDraft } from "../lesson-drafts/draft-contract";
import { UnfitLessonError, checkWrittenDraft } from "../material/check-written-draft";
import { formatEarlier, formatMaterial } from "../material/format-material";
import { readMaterial } from "../material/read-material";
import { toWrittenDraft } from "../material/to-written-draft";
import { type Failure, fail, readNames, toAnalytics } from "./_utils/ask-place";
import { findAsk } from "./_utils/draft-ask-row";
import { openAttachments } from "./_utils/open-attachments";
import { saveAskedDraft } from "./_utils/save-asked-draft";
import { type LessonNote } from "./contract";
import { type AskedMaterial } from "./read-asked-material";

/** Past this the model does without them. Code still says which lines are new. */
const MOST_EARLIER = 30_000;

function toEarlierText(files: AskedMaterial["earlier"]): string {
  const text = formatEarlier(files);
  return text.length > MOST_EARLIER ? "" : text;
}

export type WrittenDraft = { draft: LessonDraft; leftOut: LessonNote[]; status: "written" };

/**
 * Internal workflow bridge, one model call. The model says what goes on each screen and names its
 * code; the code itself is copied here, and a lesson its material doesn't bear out is never billed.
 */
export async function writeAskedLesson({
  askId,
  holdId,
  material: { earlier, lesson, pages, pictureIds, place, video },
}: {
  askId: string;
  holdId: string | null;
  material: AskedMaterial;
}): Promise<Failure | WrittenDraft> {
  const ask = foundRow(await findAsk({ id: askId }));
  const { organizationId } = ask;

  const [{ company, product, website }, pictures] = await Promise.all([
    readNames({ organizationId, productId: place.productId }),
    openAttachments({ organizationId, pictureIds }),
  ]);

  const material = readMaterial(pages);

  const check = (written: CompanyLesson) => {
    const draft = toWrittenDraft({
      earlier,
      lesson: written,
      material,
      pictureIds,
      place,
      video,
      website,
    });

    return { draft, leftOut: checkWrittenDraft({ draft, earlier, lesson: written, material }) };
  };

  const { data, error } = await safeAsync(() =>
    writeCompanyLesson({
      analytics: toAnalytics(ask, holdId),
      assertUsable: (written) => void check(written),
      company,
      earlier: toEarlierText(earlier),
      hasVideo: video !== null && Object.keys(video.moments).length > 0,
      language: place.language,
      lesson,
      material: formatMaterial(material),
      opensOnVideo: video !== null,
      pictures,
      product,
      task: lesson ? "" : place.title.trim(),
    }),
  );

  if (error instanceof UnfitLessonError) {
    return fail(error.problem, error.said);
  }

  if (error) {
    throw error;
  }

  const { draft, leftOut } = check(data.data);

  return {
    // A course's lesson leads to the next one, not out to the product.
    draft: lesson ? { ...draft, action: { label: "", url: "" } } : draft,
    leftOut,
    status: "written",
  };
}

export async function saveAskedLesson({
  askId,
  written: { draft, leftOut },
}: {
  askId: string;
  written: WrittenDraft;
}): Promise<void> {
  await saveAskedDraft({ askId, draft, leftOut });
}
