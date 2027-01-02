import { storeProofFile } from "@zoonk/core/teams/proof/proof-files";
import { appPostRoute } from "@zoonk/learner-web/lib/http/app-post-route";

/** Keeps a photo or a PDF for a day, until the change that records it. */
export const POST = appPostRoute("/api/proof-files", async (request) => {
  const form = await request.formData();
  const company = form.get("company");
  const file = form.get("file");

  if (typeof company !== "string" || !(file instanceof File)) {
    return { message: "No file", status: "invalid" };
  }

  return storeProofFile({
    bytes: new Uint8Array(await file.arrayBuffer()),
    company,
    type: file.type,
    whose: form.get("whose") === "person" ? "person" : "company",
  });
});
