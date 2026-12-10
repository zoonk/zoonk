import { describe, expect, it } from "vitest";
import { getReadingReasoning } from "./reading-reasoning";
import { type ResearchDocument } from "./research-documents";

function textDocument(chars: number): ResearchDocument {
  return { file: null, images: [], text: "a".repeat(chars), title: "Notes", url: null };
}

function fileDocument(mediaType: string): ResearchDocument {
  return {
    file: { data: new Uint8Array([1]), mediaType },
    images: [],
    text: null,
    title: "Upload",
    url: null,
  };
}

describe(getReadingReasoning, () => {
  it("reads a page of notes or a photo at low reasoning, and a whole notice at the default", () => {
    expect(getReadingReasoning({ documents: [textDocument(1945)] })).toBe("low");
    expect(getReadingReasoning({ documents: [fileDocument("image/jpeg")] })).toBe("low");
    expect(getReadingReasoning({ documents: [textDocument(90_000)] })).toBeUndefined();

    expect(
      getReadingReasoning({ documents: [textDocument(15_000), textDocument(15_000)] }),
    ).toBeUndefined();
  });

  it("reads a file it can't size at the default, and keeps the caller's reasoning", () => {
    expect(getReadingReasoning({ documents: [fileDocument("application/pdf")] })).toBeUndefined();
    expect(getReadingReasoning({ documents: [textDocument(100)], reasoning: "high" })).toBe("high");
  });
});
