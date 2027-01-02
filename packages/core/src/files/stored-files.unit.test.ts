import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SOURCE_ROOT = fileURLToPath(new URL("..", import.meta.url));

/** The Blob SDK's own write, and the helpers around it. */
const STORES_A_FILE = /(?<![.\w])(?:put|uploadAudio|uploadImage|uploadOptimizedImage)\(/u;

/**
 * Every file of ours that stores one, with what keeps a company team's words from a public address.
 * A new one is added here with its answer: ask who may read what the file is made from
 * (`library/private-to.ts`), and store it for them alone.
 */
const KEPT_FROM_THE_PUBLIC: Record<string, string> = {
  "audio/_utils/speech-clips.ts": "private for its learner; a team's course teaches no language",
  "audio/upload-audio.ts": "a helper: its caller picks the access",
  "audio/voice-clip.ts":
    "words of the shared language library; a team's course teaches no language",
  "brands/attachments/_utils/attached-copies.ts": "private when the lesson is the team's",
  "brands/attachments/_utils/store-attachment.ts": "always private",
  "brands/logo/save-brand-logo.ts": "the public logo of a company's own website",
  "brands/look/keep-font.ts": "a typeface a company's own website gives everyone",
  "brands/pages/change-brand-logo.ts": "the company's public logo",
  "brands/products/add-product-picture.ts": "a product's picture on the company's public page",
  "contracts/contract-file.ts": "always private",
  "images/upload-image.ts": "a helper: its caller picks the access",
  "images/upload-optimized-image.ts": "a helper for pictures anyone may see",
  "language/exam-speaking/_utils/speaking-photos.ts": "a public exam's own photos",
  "library/courses/course-icon.ts": "drawn for public courses only",
  "library/icons/lesson-icon-library.ts": "a private lesson adds only what every lesson is offered",
  "library/listening/listening-audio-part.ts": "shared passages of a public exam",
  "library/listening/voice-listening-set.ts": "shared passages of a public exam",
  "library/media/_utils/save-image-asset.ts": "private when the lesson has a reader",
  "library/products/product-media.ts": "a product's public pictures",
  "library/sources/public-file-copy.ts": "always private",
  "library/sources/upload-blob.ts": "always private",
  "mind-maps/_utils/save-mind-map-image.ts": "private when the chapter has a reader",
  "people/pictures/keep-google-photo.ts": "a picture on someone's own public page",
  "people/pictures/save-picture.ts": "a picture someone put on their own public page",
  "people/publish/page-removal.ts": "a blank picture over one somebody took back",
  "schools/data/deletion-log.ts": "always private: ids of what a school deleted",
  "schools/messages/voice-message.ts": "always private: a school's words to one family",
  "schools/schools/change-crest.ts": "the school's own crest, and nobody in it",
  "schools/work/keep-file.ts": "always private: what a student handed in or a family sent",
  "spoken-takes/share-disputed-take.ts": "always private",
  "staff/missing-audio.ts": "words of the shared language library, recorded by staff",
  "teams/company/change-logo.ts": "the company's public logo",
  "teams/company/read-company-site.ts": "the logo of a public website",
  "teams/proof/proof-files.ts": "always private",
};

function listStoringFiles(): string[] {
  return readdirSync(SOURCE_ROOT, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
    .map((entry) => relative(SOURCE_ROOT, join(entry.parentPath, entry.name)))
    .filter((file) => !file.endsWith(".test.ts") && !file.includes("_test-utils"))
    .filter((file) => STORES_A_FILE.test(readFileSync(join(SOURCE_ROOT, file), "utf8")))
    .toSorted();
}

describe("a file made from a company team's words", () => {
  it("never reaches a public address, wherever files are stored", () => {
    expect(listStoringFiles()).toStrictEqual(Object.keys(KEPT_FROM_THE_PUBLIC).toSorted());
  });
});
