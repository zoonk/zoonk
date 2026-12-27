import { storeStagePhoto } from "@zoonk/core/schools/work/store-work-file";
import { appPostRoute } from "@zoonk/learner-web/lib/http/app-post-route";
import { isUuid } from "@zoonk/utils/uuid";

/** A photo of the page a child wrote on, while their teacher checks how each one writes. */
export const POST = appPostRoute("stagePhotoRoute", async (request) => {
  const form = await request.formData();

  const [classSubjectId, enrollmentId, file] = ["subject", "enrollment", "file"].map((name) =>
    form.get(name),
  );

  if (!isUuid(classSubjectId) || !isUuid(enrollmentId) || !(file instanceof File)) {
    return { status: "invalid" };
  }

  const upload = { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name };
  return storeStagePhoto({ classSubjectId, enrollmentId, upload });
});
