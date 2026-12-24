import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { type SaveSheet, saveSheet } from "@zoonk/core/schools/tests/save-sheet";
import { storeSheetPicture } from "@zoonk/core/schools/work/store-work-file";
import { appPostRoute } from "@zoonk/learner-web/lib/http/app-post-route";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { logWarning } from "@zoonk/utils/logger";

type Answer = SaveSheet["answers"][number];

function readSheet(form: FormData) {
  const sent = form.get("sheet");

  try {
    return saveSheet.input.safeParse(typeof sent === "string" ? JSON.parse(sent) : null);
  } catch (error) {
    logWarning("A sheet arrived that isn't JSON:", error);
    return saveSheet.input.safeParse(null);
  }
}

/** The answer with its picture stored, or why it couldn't be. */
async function withPicture({
  answer,
  file,
  sheet: { assignmentId, enrollmentId },
}: {
  answer: Answer;
  file: FormDataEntryValue | null;
  sheet: Pick<SaveSheet, "assignmentId" | "enrollmentId">;
}) {
  if (!(file instanceof File)) {
    return { answer: { ...answer, picture: null }, status: "stored" as const };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const upload = { bytes, name: file.name, type: file.type };
  const kept = await storeSheetPicture({ assignmentId, enrollmentId, upload });

  return kept.status === "ready"
    ? { answer: { ...answer, picture: kept.data.file }, status: "stored" as const }
    : { status: "refused" as const, why: kept };
}

/**
 * One sheet a phone read, with what was written in its boxes as pictures named by their question. A route,
 * not a Server Action: a phone may send this after a release its page has never seen.
 */
export const POST = appPostRoute("testSheetsRoute", async (request) => {
  const form = await request.formData();
  const { data: sheet, error } = readSheet(form);

  if (!sheet) {
    await logRefusedInput("testSheetsRoute", error);
    return { status: "invalid" };
  }

  const stored = await Promise.all(
    sheet.answers.map((answer) =>
      withPicture({ answer, file: form.get(answer.questionId), sheet }),
    ),
  );

  const refused = stored.find((one) => one.status === "refused");

  return refused
    ? refused.why
    : changeSchool(saveSheet, {
        ...sheet,
        answers: stored.flatMap((one) => (one.status === "stored" ? [one.answer] : [])),
      });
});
