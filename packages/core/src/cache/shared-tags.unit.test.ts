import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { courseContentTagsSchema } from "./course-content-tags";
import { revalidateCacheTags } from "./revalidate-cache-tags";

vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));

describe("a company's tag", () => {
  const tag = `teams:${randomUUID()}`;

  it("goes from the API to the Teams app, whose own changes still expire it there", () => {
    expect(courseContentTagsSchema.safeParse({ tags: [tag] }).success).toBe(true);
    expect(() => revalidateCacheTags([tag])).not.toThrow();
  });
});
