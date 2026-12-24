import { readTheirMessage } from "@/lib/message-target";
import { storeAnswerFile } from "@zoonk/core/schools/messages/store-answer-file";
import { appPostRoute } from "@zoonk/learner-web/lib/http/app-post-route";

/** A paper, a photo or a voice for one answer, by whoever that message was sent to. */
export const POST = appPostRoute("newMessageFileRoute", async (request) => {
  const form = await request.formData();
  const [deliveryId, file, link] = ["delivery", "file", "link"].map((name) => form.get(name));

  if (!(file instanceof File)) {
    return { status: "invalid" };
  }

  const message = await readTheirMessage({ deliveryId, link });

  if (!message) {
    return { status: "notFound" };
  }

  return storeAnswerFile({
    deliveryId: message.id,
    schoolId: message.schoolId,
    upload: { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name, type: file.type },
  });
});
