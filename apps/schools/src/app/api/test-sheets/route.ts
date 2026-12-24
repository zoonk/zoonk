import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { type SaveSheet, saveSheet } from "@zoonk/core/schools/tests/save-sheet";
import { storeSheetPicture } from "@zoonk/core/schools/work/store-work-file";
import { appPostRoute } from "@zoonk/learner-web/lib/http/app-post-route";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { safeAsync } from "@zoonk/utils/error";

function readSheet(form: FormData): unknown {
  const sent = form.get("sheet");
  return typeof sent === "string" ? JSON.parse(sent) : null;
}

/**
 * One sheet a phone read, with what was written in its boxes as pictures named by their question. A route,
 * not a Server Action: a phone may send this after a release its page has never seen.
 */
export const POST = appPostRoute("testSheetsRoute", async (request) => {
  const form = await request.formData();
  const { data: json } = await safeAsync(async () => readSheet(form));
  const { data: sheet, error } = saveSheet.input.safeParse(json);

  if (!sheet) {
    await logRefusedInput("testSheetsRoute", error);
    return { status: "invalid" };
  }

  const { assignmentId, enrollmentId } = sheet;
  const answers: SaveSheet["answers"] = [];

  for (const answer of sheet.answers) {
    const file = form.get(answer.questionId);

    if (file instanceof File) {
      // oxlint-disable-next-line no-await-in-loop -- A few small pictures, one after another, so a slow school line isn't flooded.
      const kept = await storeSheetPicture({
        assignmentId,
        enrollmentId,
        upload: {
          bytes: new Uint8Array(await file.arrayBuffer()),
          name: file.name,
          type: file.type,
        },
      });

      if (kept.status !== "ready") {
        return kept.status === "tooBig" || kept.status === "unreadable"
          ? { status: "invalid" }
          : kept;
      }

      answers.push({ ...answer, picture: kept.data.file });
    } else {
      answers.push({ ...answer, picture: null });
    }
  }

  return changeSchool(saveSheet, { ...sheet, answers });
});
