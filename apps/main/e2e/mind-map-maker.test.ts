import { type Page } from "@playwright/test";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { expectHydrated, holdScripts } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { normalizeString } from "@zoonk/utils/string";
import { expect, test } from "./fixtures";
import { pasteInto } from "./paste";

/** A one-pixel picture, so the map has a picture without a file to serve. */
const PICTURE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HJ4BAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

const MAP_PAGE = /\/mind-maps\/[0-9a-f-]{36}$/u;

/** The API's answer to a guest's file past their uploads, before Blob sees it. */
const GUEST_UPLOADS_USED = {
  error: {
    code: "USAGE_LIMIT_REACHED",
    details: { limit: { availableAt: null, period: "total", resource: "upload", tier: "guest" } },
    message: "This plan's limit is reached",
  },
};

function structure(title: string) {
  return {
    branches: ["Moon", "Sun", "Coast"].map((name) => ({
      drawing: name,
      explanation: `What the ${name} does`,
      points: [name],
      title: name,
    })),
    centralIdea: "The Moon pulls the sea",
    comparison: null,
    summary: "Tides rise and fall twice a day",
    title,
  };
}

/** A public map someone already asked for, finished and checked, under the words a visitor types. */
async function createPublicMap(title: string) {
  const now = new Date();

  return db
    .insert(tables.mindMaps)
    .values({
      generatedAt: now,
      identityKey: normalizeString(title),
      imageCheckedAt: now,
      imageHeight: 1,
      imageUrl: PICTURE,
      imageWidth: 1,
      language: "en",
      normalizedTitle: normalizeString(title),
      scope: "How tides work",
      slug: `tides-${uniqueTag(8).toLowerCase()}`,
      status: "completed",
      structure: structure(title),
      thumbnailUrl: PICTURE,
      title,
      visibility: "public",
    })
    .returning()
    .then(foundRow);
}

async function makeMap(page: Page, words: string) {
  await page.goto("/features/mind-maps");
  await page.getByRole("textbox", { name: "A mind map of" }).fill(words);
  await page.getByRole("button", { name: "Make my map" }).click();

  await expect(page).toHaveURL(MAP_PAGE);
}

test.describe("Mind map maker", () => {
  test("a visitor's topic becomes a guest's map, waiting at its own address", async ({ page }) => {
    const words = `Volcanoes under the sea ${uniqueTag()}`;

    await makeMap(page, words);

    // E2E has no model, so reading the request stays in progress, as it does while a model reads.
    await expect(page.getByRole("heading", { name: words })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Understanding" })).toBeAttached();

    const id = new URL(page.url()).pathname.split("/").at(-1) ?? "";

    const row = foundRow(
      await db.query.learnerMindMaps.findFirst({
        columns: { words: true },
        where: { id },
        with: { user: { columns: { isAnonymous: true } } },
      }),
    );

    expect(row).toEqual({ user: { isAnonymous: true }, words });

    await page.reload();

    await expect(page.getByRole("heading", { name: words })).toBeVisible();
  });

  test("a topic someone already mapped opens finished, with nothing to wait for", async ({
    page,
  }) => {
    const title = `Tides ${uniqueTag()}`;
    await createPublicMap(title);

    await makeMap(page, title.toLowerCase());

    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.getByRole("link", { name: "Download as PNG" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Share" })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Understanding" })).toHaveCount(0);
  });

  test("a guest's file past their uploads asks for an account, never to try again", async ({
    page,
  }) => {
    // E2E has no Blob store, so the refusal comes from here, as the API sends it.
    await page.route("**/v1/uploads/tokens", (route) =>
      route.fulfill({ json: GUEST_UPLOADS_USED, status: 403 }),
    );

    await page.goto("/features/mind-maps");

    const paperclip = page.getByLabel("Add a file or a photo");
    await expectHydrated(paperclip);

    await paperclip.setInputFiles({
      buffer: Buffer.from("%PDF-1.4"),
      mimeType: "application/pdf",
      name: "notes.pdf",
    });

    await expect(page.getByText("That’s all you can try without an account")).toBeVisible();
    await expect(page.getByRole("link", { name: "Create a free account" })).toBeVisible();
    await expect(page.getByText("We couldn’t add that")).toHaveCount(0);
  });

  test("a visitor's text past a guest's bounds stays as a chip that says so, and the map goes from their words", async ({
    page,
  }) => {
    const words = `Coral reefs ${uniqueTag()}`;
    const box = page.getByRole("textbox", { name: "A mind map of" });
    const make = page.getByRole("button", { name: "Make my map" });

    await page.goto("/features/mind-maps");
    await expectHydrated(box);
    await box.fill(words);
    await pasteInto(box, "Reefs grow slowly. ".repeat(700));

    await expect(page.getByRole("list", { name: "Your material" })).toContainText("Reefs grow");
    await expect(box).toHaveValue(words);

    // Pasted text waits on the device until it's sent; a guest's past their bounds stops the send.
    await make.click();

    await expect(page.getByRole("list", { name: "Your material" })).toContainText("Too much text");
    await expect(page.getByRole("link", { name: "Create a free account" })).toBeVisible();
    await expect(box).toHaveValue(words);

    await make.click();

    await expect(page).toHaveURL(MAP_PAGE);

    const id = new URL(page.url()).pathname.split("/").at(-1) ?? "";

    await expect(
      db.query.learnerMindMaps
        .findFirst({ columns: { sourceIds: true, words: true }, where: { id } })
        .then(foundRow),
    ).resolves.toEqual({ sourceIds: [], words });
  });

  test("words typed and a text pasted before the page's code arrives stay apart", async ({
    page,
  }) => {
    const words = `Coral reefs ${uniqueTag()}`;
    const release = await holdScripts(page);

    await page.goto("/features/mind-maps", { waitUntil: "domcontentloaded" });
    const box = page.getByRole("textbox", { name: "A mind map of" });
    await box.fill(words);
    await pasteInto(box, "Reefs grow slowly. ".repeat(700));
    await release();

    const material = page.getByRole("list", { name: "Your material" });

    await expect(material).toContainText("Reefs grow slowly.");
    await expect(box).toHaveValue(words);
    await expect(material).not.toContainText("Coral reefs");
  });

  test("sent again after its answer was lost, the same box makes one map", async ({ page }) => {
    const words = `Glaciers ${uniqueTag()}`;
    let lost = false;

    // The first ask reaches the server and makes the map, but its answer never comes back.
    await page.route("**/features/mind-maps", async (route) => {
      const request = route.request();

      if (lost || request.method() !== "POST" || !request.postData()?.includes(words)) {
        await route.fallback();
        return;
      }

      lost = true;
      await route.fetch();
      await route.abort();
    });

    await page.goto("/features/mind-maps");
    const box = page.getByRole("textbox", { name: "A mind map of" });
    await expectHydrated(box);
    await box.fill(words);
    await page.getByRole("button", { name: "Make my map" }).click();

    await expect(page.getByText("We couldn’t start your map. Try again.")).toBeVisible();

    await page.getByRole("button", { name: "Make my map" }).click();

    await expect(page).toHaveURL(MAP_PAGE);

    await expect(
      db.$count(tables.learnerMindMaps, eq(tables.learnerMindMaps.words, words)),
    ).resolves.toBe(1);
  });

  test("a public map saved by a visitor shows as saved when they come back, and a second press removes it", async ({
    page,
  }) => {
    const map = await createPublicMap(`Tides ${uniqueTag()}`);
    const save = page.getByRole("button", { exact: true, name: "Save" });
    const saved = page.getByRole("button", { exact: true, name: "Saved" });

    await page.goto(`/map/${map.slug}`);
    await expectHydrated(save);
    await save.click();

    await expect(page.getByText("Saved to your mind maps.")).toBeVisible();

    await expect(
      db.$count(tables.learnerMindMaps, eq(tables.learnerMindMaps.mindMapId, map.id)),
    ).resolves.toBe(1);

    await page.reload();

    await expect(saved).toHaveAttribute("aria-pressed", "true");

    await saved.click();

    await expect(save).toHaveAttribute("aria-pressed", "false");

    await expect
      .poll(() =>
        db.$count(
          tables.learnerMindMaps,
          matching.learnerMindMaps({ mindMapId: map.id, status: { in: ["reading", "linked"] } }),
        ),
      )
      .toBe(0);

    await page.reload();

    await expect(save).toBeEnabled();
    await expect(save).toHaveAttribute("aria-pressed", "false");
  });
});
