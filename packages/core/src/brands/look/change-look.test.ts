import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { Response as FileResponse, fetch } from "undici";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { keepPrivateBlobsInMemory } from "../../_test-utils/blob-uploads";
import {
  brandMemberFixture,
  signBrandChanges,
  signInAs,
  signInWithPasskey,
} from "../../_test-utils/brand-member";
import { connectTool } from "../../_test-utils/brand-tool";
import { type CompanyWorld, companyWorld } from "../../_test-utils/company-world";
import { askApi } from "../../follow-ups/ask-api";
import { proposeChanges } from "../capabilities/changes";
import { attachFont } from "../capabilities/fonts";
import { runBrandCapability } from "../capabilities/run-capability";
import { approveBrandChanges } from "../changes/decide-brand-changes";
import { getBrandChangeReview } from "../changes/get-brand-change-review";
import { undoBrandChanges } from "../changes/publish-brand-changes";
import { getBrandPage } from "../pages/get-brand-page";
import { publishBrandPage } from "../pages/publish-brand-page";
import { addFont } from "./add-font";
import { getDrawnLook } from "./get-company-look";
import { type CompanyLook } from "./look-contract";
import { readPageFont, readTeamFont } from "./read-font";
import { readLookAgain } from "./read-look-again";

vi.mock("undici", async (original) => ({ ...(await original<object>()), fetch: vi.fn() }));

vi.mock("@vercel/blob", async (original) => ({
  ...(await original<object>()),
  get: vi.fn(),
  put: vi.fn(),
}));

vi.mock("../../follow-ups/ask-api", () => ({ askApi: vi.fn() }));

vi.mock("@better-auth/cimd/node", async () => {
  const { fetchToolMetadata } = await import("../../../../auth/src/_test-utils/brand-tools");
  return { fetchClientMetadataResource: fetchToolMetadata };
});

const FONTS = join(import.meta.dirname, "../../images/fonts");
const FIRST_FILE = 0;
const LARGE_FILE = "https://halden.example/large.ttf";

const LOOK: CompanyLook = {
  colors: { button: "#1f6b57", page: "#fbf7ef", text: "#22302b" },
  corner: 6,
  dark: null,
  text: { fontId: null, kind: "sans" },
  title: { fontId: null, kind: "serif", tracking: -10, weight: 500 },
};

const withFont = (fontId: string): CompanyLook => ({ ...LOOK, title: { ...LOOK.title, fontId } });

const readFont = (name: string) => readFile(join(FONTS, `${name}.ttf`));

/** Where a file says what style it's written in, and how it says italic. */
const STYLE = { italic: 1, offsetAt: 8, styleAt: 62 };

function slant(font: Buffer): Buffer {
  const slanted = Buffer.from(font);
  const table = font.readUInt32BE(font.indexOf("OS/2") + STYLE.offsetAt);
  slanted.writeUInt16BE(STYLE.italic, table + STYLE.styleAt);
  return slanted;
}

async function send(organizationId: string, ...files: { bytes: Uint8Array; name: string }[]) {
  const added = await addFont({ files, organizationId });

  if (added.status !== "added") {
    throw new Error(`Expected a typeface, got ${added.status}`);
  }

  return added.font;
}

async function sendHalden(organizationId: string) {
  return send(organizationId, {
    bytes: await readFont("NotoSansArmenian-650"),
    name: "Halden-Regular.ttf",
  });
}

function publish(
  { organizationId }: Pick<CompanyWorld, "organizationId">,
  { look, was = null }: { look: CompanyLook | null; was?: CompanyLook | null },
) {
  return publishBrandPage({
    edit: { language: "en", set: { look }, was: { look: was } },
    organizationId,
  });
}

/** Its AI suggests a look, and the owner opens it to decide. */
async function propose({ organizationId, owner, site }: CompanyWorld, look: CompanyLook) {
  await connectTool({ organizationId, user: owner });

  const proposed = await runBrandCapability({
    capability: proposeChanges,
    input: { fixes: [{ changes: [{ id: site.id, model: "BrandSite", set: { look } }] }] },
  });

  const key = await signInWithPasskey(owner);
  return { key, proposed };
}

const attach = (...urls: string[]) =>
  runBrandCapability({ capability: attachFont, input: { name: "Halden", urls } });

const batchOf = (answer: object) =>
  "data" in answer ? (answer.data as { batchId: string }).batchId : "";

describe("what a company's page wears", () => {
  beforeEach(() => {
    keepPrivateBlobsInMemory();
    vi.mocked(askApi).mockReset();
  });

  it("changes for an admin, never for a member, and comes back with an undo", async () => {
    const world = await companyWorld();
    const { organizationId, owner } = world;
    const member = await brandMemberFixture({ organizationId, role: "member" });

    await signInAs(member.user);

    await expect(publish(world, { look: LOOK })).resolves.toStrictEqual({ status: "forbidden" });

    await expect(addFont({ files: [], organizationId })).resolves.toMatchObject({
      status: "forbidden",
    });

    await expect(readLookAgain({ organizationId })).resolves.toMatchObject({ status: "forbidden" });

    await signInAs(owner);
    await publish(world, { look: LOOK });

    await expect(getBrandPage({ organizationId })).resolves.toMatchObject({
      company: { look: LOOK },
    });

    const off = await publish(world, { look: null, was: LOOK });

    await expect(getDrawnLook(organizationId)).resolves.toBeNull();

    await undoBrandChanges({
      input: { batchId: "batchId" in off ? off.batchId : "" },
      organizationId,
    });

    await expect(getBrandPage({ organizationId })).resolves.toMatchObject({
      company: { look: LOOK },
    });
  });

  it("keeps what a teammate published first", async () => {
    const world = await companyWorld();
    await signInAs(world.owner);
    const theirs = { ...LOOK, corner: "pill" as const };

    await publish(world, { look: theirs });

    await expect(publish(world, { look: LOOK })).resolves.toStrictEqual({ status: "changed" });

    await expect(getBrandPage(world)).resolves.toMatchObject({ company: { look: theirs } });
  });

  it("takes only the company's own typefaces, from a person and from their AI", async () => {
    const [world, other] = await Promise.all([companyWorld(), companyWorld()]);
    await signInAs(other.owner);
    const theirs = await sendHalden(other.organizationId);
    await signInAs(world.owner);

    await expect(publish(world, { look: withFont(theirs.id) })).resolves.toMatchObject({
      status: "invalid",
    });

    const { proposed } = await propose(world, withFont(theirs.id));

    expect(proposed).toMatchObject({ status: "invalid" });

    const own = await sendHalden(world.organizationId);
    await publish(world, { look: withFont(own.id) });

    await expect(getDrawnLook(world.organizationId)).resolves.toMatchObject({
      title: { font: { files: [{ url: `/look/${own.id}/0` }] } },
    });
  });

  it("publishes what an approver saw, or nothing once the page or its typeface changed", async () => {
    const [world, edited] = await Promise.all([companyWorld(), companyWorld()]);
    const { organizationId, owner } = world;

    await signInAs(owner);
    const font = await sendHalden(organizationId);
    const { key, proposed } = await propose(world, withFont(font.id));
    const batchId = batchOf(proposed);

    await expect(getBrandChangeReview({ batchId })).resolves.toMatchObject({
      changes: [
        {
          items: [
            {
              after: withFont(font.id),
              before: null,
              fonts: [{ id: font.id, name: "Halden" }],
              kind: "look",
            },
          ],
        },
      ],
    });

    const decision = await signBrandChanges({ batchId, key, organizationId });
    await db.delete(tables.brandFonts).where(eq(tables.brandFonts.id, font.id));

    await expect(approveBrandChanges(decision)).resolves.toMatchObject({
      fixes: [{ status: "stale" }],
    });

    const later = await propose(edited, LOOK);
    const late = { batchId: batchOf(later.proposed), organizationId: edited.organizationId };
    const signed = await signBrandChanges({ ...late, key: later.key });
    const theirs = { ...LOOK, corner: 0 };
    await publish(edited, { look: theirs });

    await expect(approveBrandChanges(signed)).resolves.toMatchObject({
      fixes: [{ status: "stale" }],
    });

    await expect(getBrandPage(edited)).resolves.toMatchObject({ company: { look: theirs } });
  });

  it("shows anyone the typeface it wears, and its other ones to its team alone", async () => {
    const [world, other] = await Promise.all([companyWorld(), companyWorld()]);
    const { organizationId, owner } = world;
    await signInAs(owner);
    const { id: fontId } = await sendHalden(organizationId);
    const place = { file: FIRST_FILE, fontId };

    await expect(readPageFont({ ...place, organizationId })).resolves.toBeNull();
    await expect(readTeamFont(place)).resolves.toMatchObject({ contentType: "font/ttf" });

    await publish(world, { look: withFont(fontId) });
    await signInAs(other.owner);

    await expect(readTeamFont(place)).resolves.toBeNull();

    await expect(
      readPageFont({ ...place, organizationId: other.organizationId }),
    ).resolves.toBeNull();

    await expect(readPageFont({ ...place, organizationId })).resolves.toMatchObject({
      contentType: "font/ttf",
    });
  });

  it("keeps a typeface once, without its italics, and none of it when a file can't be used", async () => {
    const { organizationId, owner } = await companyWorld();
    await signInAs(owner);
    const regular = await readFont("NotoSansArmenian-650");

    const files = [
      { bytes: slant(regular), name: "Halden-Italic.ttf" },
      { bytes: regular, name: "Halden-Regular.ttf" },
    ];

    await expect(
      addFont({
        files: [...files, { bytes: Buffer.from("Read me first"), name: "License.ttf" }],
        organizationId,
      }),
    ).resolves.toStrictEqual({ problems: [{ file: 2, problem: "unreadable" }], status: "refused" });

    const [first, again] = await Promise.all([
      send(organizationId, ...files),
      send(organizationId, ...files),
    ]);

    expect(first).toMatchObject({ files: [{ format: "truetype" }], name: "Halden" });
    expect(again).toStrictEqual(first);

    await expect(getBrandPage({ organizationId })).resolves.toMatchObject({ fonts: [first] });
  });

  it("keeps the typeface a company's AI sends, and names the file it can't use", async () => {
    const { organizationId, owner } = await companyWorld();

    const [font, large] = await Promise.all([
      readFont("NotoSansArmenian-650"),
      readFont("NotoSans-650"),
    ]);

    vi.mocked(fetch).mockImplementation(
      async (url) => new FileResponse(url === LARGE_FILE ? large : font),
    );

    await connectTool({ organizationId, user: owner });

    await expect(attach("https://halden.example/regular.ttf")).resolves.toMatchObject({
      data: { name: "Halden", weights: [{ from: 650, to: 650 }] },
      status: "ok",
    });

    await expect(attach("https://halden.example/regular.ttf", LARGE_FILE)).resolves.toMatchObject({
      message: expect.stringContaining(`${LARGE_FILE} is over 400 KB`),
      status: "invalid",
    });

    await expect(attach("http://halden.example/regular.ttf")).resolves.toMatchObject({
      status: "invalid",
    });

    await expect(
      db.$count(tables.brandFonts, eq(tables.brandFonts.organizationId, organizationId)),
    ).resolves.toBe(1);
  });

  it("reads its website a few times a day, and changes nothing by itself", async () => {
    const { organizationId, owner } = await companyWorld();
    await signInAs(owner);
    vi.mocked(askApi).mockResolvedValue({ fonts: [], look: LOOK, status: "read" });

    await expect(readLookAgain({ organizationId })).resolves.toMatchObject({ look: LOOK });
    await expect(getDrawnLook(organizationId)).resolves.toBeNull();

    const used = await db.query.verifications
      .findFirst({ where: { identifier: { like: `brand-look:reading:${organizationId}` } } })
      .then(foundRow);

    await db
      .insert(tables.verifications)
      .values(
        Array.from({ length: 19 }, () => ({
          expiresAt: used.expiresAt,
          identifier: used.identifier,
          value: randomUUID(),
        })),
      );

    vi.mocked(askApi).mockClear();

    await expect(readLookAgain({ organizationId })).resolves.toStrictEqual({ status: "limited" });
    expect(askApi).not.toHaveBeenCalled();
  });
});
