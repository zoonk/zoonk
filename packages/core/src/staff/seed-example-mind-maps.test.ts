import { randomUUID } from "node:crypto";
import {
  STAFF_PROPOSE_SCOPE,
  STAFF_READ_SCOPE,
  STAFF_REPAIR_SCOPE,
} from "@zoonk/auth/cli-login-contract";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { toSlug } from "@zoonk/utils/string";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import { getPublicMindMap } from "../mind-maps/public-mind-maps";
import { type ExampleMindMap, seedExampleMindMaps } from "./seed-example-mind-maps";

async function signInCli(scopes = [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE]) {
  const user = await userFixture({ role: "admin" });
  const { accessToken } = await cliTokenFixture({ scopes, user });
  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
}

function exampleMap({
  key,
  language,
  picture,
}: Pick<ExampleMindMap, "key" | "language" | "picture">): ExampleMindMap {
  const title = `Example ${key} ${randomUUID()}`;
  const branch = { drawing: "a ruler", explanation: "Why it matters.", points: ["One point."] };

  return {
    key,
    language,
    picture,
    structure: {
      branches: [1, 2, 3].map((number) => ({ ...branch, title: `Branch ${number}` })),
      centralIdea: "Atoms are far too small to see,\n yet they make up the ink.",
      comparison: null,
      summary: "Atoms are tiny.",
      title,
    },
  };
}

function countMaps(maps: ExampleMindMap[]) {
  return db.$count(
    tables.mindMaps,
    matching.mindMaps({ title: { in: maps.map((map) => map.structure.title) } }),
  );
}

describe(seedExampleMindMaps, () => {
  it("previews with a read login and applies only with the repair scope", async () => {
    const maps = [exampleMap({ key: "atom", language: "en", picture: null })];

    await signInCli([STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE]);

    await expect(seedExampleMindMaps({ apply: false, maps })).resolves.toStrictEqual({
      maps: [
        {
          key: "atom",
          language: "en",
          slug: toSlug(maps[0]?.structure.title ?? ""),
          status: "wouldInsert",
        },
      ],
      status: "preview",
    });

    await expect(seedExampleMindMaps({ apply: true, maps })).resolves.toStrictEqual({
      status: "missingScope",
    });

    vi.mocked(headers).mockResolvedValue(new Headers());

    await expect(seedExampleMindMaps({ apply: true, maps })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    await expect(countMaps(maps)).resolves.toBe(0);
  });

  it("inserts listed public maps with their picture once, and a second run changes nothing", async () => {
    const maps = [
      exampleMap({
        key: "atom",
        language: "en",
        picture: { height: 1024, path: "/marketing/mind-maps/en-atom.webp", width: 1024 },
      }),
      exampleMap({ key: "percent", language: "pt", picture: null }),
    ];

    await signInCli();

    const first = await seedExampleMindMaps({ apply: true, maps });

    expect(first).toMatchObject({
      maps: [
        { key: "atom", language: "en", status: "inserted" },
        { key: "percent", language: "pt", status: "inserted" },
      ],
      status: "applied",
    });

    const [atom, percent] = "maps" in first ? first.maps : [];

    await expect(getPublicMindMap(atom?.slug ?? "")).resolves.toMatchObject({
      mindMap: {
        image: {
          height: 1024,
          thumbnailUrl: "https://www.zoonk.com/marketing/mind-maps/en-atom.webp",
          url: "https://www.zoonk.com/marketing/mind-maps/en-atom.webp",
          width: 1024,
        },
        indexable: true,
        language: "en",
        outline: { centralIdea: "Atoms are far too small to see,\n yet they make up the ink." },
        status: "ready",
        title: maps[0]?.structure.title,
      },
      status: "ready",
    });

    await expect(getPublicMindMap(percent?.slug ?? "")).resolves.toMatchObject({
      mindMap: { image: null, indexable: true, language: "pt", status: "ready" },
    });

    await expect(
      db.query.mindMaps.findFirst({ where: { slug: atom?.slug ?? "" } }).then(foundRow),
    ).resolves.toMatchObject({
      listable: true,
      ownerId: null,
      scope: "Atoms are far too small to see, yet they make up the ink.",
      visibility: "public",
    });

    const second = await seedExampleMindMaps({ apply: true, maps });

    expect(second).toStrictEqual({
      maps: [
        { key: "atom", language: "en", slug: atom?.slug, status: "unchanged" },
        { key: "percent", language: "pt", slug: percent?.slug, status: "unchanged" },
      ],
      status: "applied",
    });

    await expect(countMaps(maps)).resolves.toBe(2);
  });
});
