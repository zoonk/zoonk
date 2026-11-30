import { describe, expect, it } from "vitest";
import { createUploadRequestSchema } from "./research-sources";

describe("an upload request", () => {
  it("accepts a file whose device gave it a blank name, since the file is already uploaded", () => {
    const parsed = createUploadRequestSchema.parse({
      fileName: "   ",
      kind: "file",
      language: "ko",
      pathname: "sources/user-1/0ba25804-caee-4130-aa44-6dd5935a2921.pdf",
    });

    expect(parsed).toMatchObject({ fileName: "", kind: "file" });
  });
});
