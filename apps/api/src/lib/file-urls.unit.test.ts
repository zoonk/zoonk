import { API_URL, MAIN_URL } from "@zoonk/utils/url";
import { describe, expect, it } from "vitest";
import { toApiImageUrl } from "./file-urls";

const CDN_IMAGE = "https://example.public.blob.vercel-storage.com/library/images/cell.webp";
const PRIVATE_IMAGE = "https://store.private.blob.vercel-storage.com/images/user-1/cell.webp";

describe(toApiImageUrl, () => {
  it("gives a path the web app serves its origin, so a client without a page can load it", () => {
    expect(toApiImageUrl("/catalog/chapters/science.webp")).toBe(
      new URL("/catalog/chapters/science.webp", MAIN_URL).toString(),
    );
  });

  it("keeps a public file's address and points a private one at the owner's file route", () => {
    expect(toApiImageUrl(CDN_IMAGE)).toBe(CDN_IMAGE);
    expect(toApiImageUrl(PRIVATE_IMAGE)).toBe(`${API_URL}/v1/files/images/user-1/cell.webp`);
  });
});
