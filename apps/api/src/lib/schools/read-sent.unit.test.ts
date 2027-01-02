import { describe, expect, it } from "vitest";
import { readSent } from "./read-sent";

function sendFile(name: string, type: string) {
  const form = new FormData();
  form.append("input", "{}");
  form.append("file", new File([new Uint8Array([1, 2, 3])], name, { type }));
  return new Request("http://localhost/v1/schools/sendSpokenLine", { body: form, method: "POST" });
}

describe(readSent, () => {
  it("hears a recording from an app that calls every file plain bytes", async () => {
    await expect(
      readSent(sendFile("answer.m4a", "application/octet-stream"), "one"),
    ).resolves.toMatchObject({ files: [{ name: "answer.m4a", type: "audio/mp4" }] });
  });

  it("keeps what an app says a file is, and what nobody can tell", async () => {
    await expect(readSent(sendFile("answer.m4a", "audio/webm"), "one")).resolves.toMatchObject({
      files: [{ type: "audio/webm" }],
    });

    await expect(
      readSent(sendFile("essay.docx", "application/octet-stream"), "one"),
    ).resolves.toMatchObject({ files: [{ type: "application/octet-stream" }] });
  });
});
