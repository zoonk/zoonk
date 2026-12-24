import { saveSheet } from "@zoonk/core/schools/tests/save-sheet";
import { storeSheet } from "@zoonk/core/schools/work/store-work-file";
import { appPostRoute } from "@zoonk/learner-web/lib/http/app-post-route";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { logWarning } from "@zoonk/utils/logger";

function readSheet(form: FormData) {
  const sent = form.get("sheet");

  try {
    return saveSheet.input.safeParse(typeof sent === "string" ? JSON.parse(sent) : null);
  } catch (error) {
    logWarning("A sheet arrived that isn't JSON:", error);
    return saveSheet.input.safeParse(null);
  }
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

  const sent = await Promise.all(
    sheet.answers.map(async ({ questionId }) => {
      const file = form.get(questionId);

      return file instanceof File
        ? [
            [
              questionId,
              { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name },
            ] as const,
          ]
        : [];
    }),
  );

  return storeSheet({ pictures: new Map(sent.flat()), sheet });
});
