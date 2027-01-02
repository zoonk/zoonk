import { hearAnswer } from "@zoonk/core/schools/messages/hear-answer";
import { readTheirMessage } from "@zoonk/core/schools/messages/read-their-message";
import { MAX_WORK_FILE_BYTES } from "@zoonk/core/schools/work/work-file-names";
import { appPostRoute } from "@zoonk/learner-web/lib/http/app-post-route";

/** What somebody said, in writing and as one of the answers, for them to look at before it's sent. */
export const POST = appPostRoute("messageHeardRoute", async (request) => {
  const form = await request.formData();
  const [deliveryId, file, link] = ["delivery", "file", "link"].map((name) => form.get(name));

  if (!(file instanceof File) || file.size > MAX_WORK_FILE_BYTES) {
    return { status: "invalid" };
  }

  const message = await readTheirMessage({ deliveryId, link });

  return message?.mayAnswer
    ? {
        data: await hearAnswer({ audio: new Uint8Array(await file.arrayBuffer()), message }),
        status: "ready",
      }
    : { status: "notFound" };
});
