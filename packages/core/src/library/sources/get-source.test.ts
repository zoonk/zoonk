import { randomUUID } from "node:crypto";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { getSource } from "./get-source";

function privateSourceFixture(ownerId: string) {
  const contentHash = `hash-${randomUUID()}`;

  return sourceFixture({
    contentHash,
    identityKey: `private:${ownerId}:upload:${contentHash}`,
    kind: "upload",
    ownerId,
    url: null,
    visibility: "private",
  });
}

describe(getSource, () => {
  beforeEach(() => {
    mockSession(null);
  });

  it("returns a public source to anyone, without its text", async () => {
    const source = await sourceFixture({ extractedText: "Edital completo" });

    const result = await getSource({ sourceId: source.id });

    expect(result).toMatchObject({ id: source.id, readStatus: "readable" });
    expect(result).not.toHaveProperty("extractedText");
  });

  it("returns a private upload only to its owner", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);
    const source = await privateSourceFixture(owner.id);

    await expect(getSource({ sourceId: source.id })).resolves.toBeNull();

    mockSession(other.id);

    await expect(getSource({ sourceId: source.id })).resolves.toBeNull();

    mockSession(owner.id);

    await expect(getSource({ sourceId: source.id })).resolves.toMatchObject({ id: source.id });
  });

  it("returns null for ids that aren't sources", async () => {
    await expect(getSource({ sourceId: "not-a-uuid" })).resolves.toBeNull();
    await expect(getSource({ sourceId: randomUUID() })).resolves.toBeNull();
  });
});
