import { storeOwnWorkFile, storeWorkFileFor } from "@zoonk/core/schools/work/store-work-file";
import { appPostRoute } from "@zoonk/learner-web/lib/http/app-post-route";
import { isUuid } from "@zoonk/utils/uuid";

/** A photo, a voice or a document for one piece of work: a student's own, or by their teacher for them. */
export const POST = appPostRoute("newWorkFileRoute", async (request) => {
  const form = await request.formData();

  const [assignmentId, enrollmentId, file] = ["assignment", "enrollment", "file"].map((name) =>
    form.get(name),
  );

  if (!isUuid(assignmentId) || !(file instanceof File)) {
    return { status: "invalid" };
  }

  const upload = {
    bytes: new Uint8Array(await file.arrayBuffer()),
    name: file.name,
    type: file.type,
  };

  return isUuid(enrollmentId)
    ? storeWorkFileFor({ assignmentId, enrollmentId, upload })
    : storeOwnWorkFile({ assignmentId, upload });
});
