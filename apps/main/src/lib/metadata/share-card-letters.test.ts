import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { satoriFonts } from "@zoonk/core/images/satori-fonts";
import { ImageResponse } from "next/og";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";

const CATALOGS = resolve(import.meta.dirname, "../../../messages");

async function readTranslatedLetters(): Promise<string> {
  const files = await readdir(CATALOGS);

  const catalogs = await Promise.all(
    files.map((file) => readFile(resolve(CATALOGS, file), "utf8")),
  );

  return [...new Set(catalogs.join(""))].join("");
}

describe("share card fonts", () => {
  it("draw every letter of our translations without a download", async () => {
    const load = fetch;
    const downloads: string[] = [];

    vi.stubGlobal("fetch", async (url: string) => {
      // `next/og` loads its own layout engine through `fetch` too, from a data URL.
      if (url.startsWith("data:")) {
        return load(url);
      }

      downloads.push(url);
      return new Response("");
    });

    const letters = createElement("div", {}, await readTranslatedLetters());
    await new ImageResponse(letters, { fonts: satoriFonts }).arrayBuffer();

    expect(
      downloads,
      "A card loses each letter whose font fails to download. Add its font to core's satori-fonts.",
    ).toStrictEqual([]);
  });
});
