import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { SATORI_TITLE_WEIGHT, satoriFonts } from "@zoonk/core/images/satori-fonts";
import { ImageResponse } from "next/og";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";

const CATALOGS = resolve(import.meta.dirname, "../../../messages");

/** A course's title and a company's name use letters our translations don't. */
const NAMES_AND_TITLES = "髙﨑 𠮷野 ㈱ 頰 𠮟 塡 剝 数学Ⅱ ㈜ 수학Ⅱ ㎡";

async function readLetters(): Promise<string> {
  const files = await readdir(CATALOGS);

  const catalogs = await Promise.all(
    files.map((file) => readFile(resolve(CATALOGS, file), "utf8")),
  );

  return [...new Set([NAMES_AND_TITLES, ...catalogs].join(""))].join("");
}

describe("share card fonts", () => {
  it.each([
    { fontWeight: 400, words: "text" },
    { fontWeight: SATORI_TITLE_WEIGHT, words: "headlines" },
  ])(
    "draw every letter of our $words, names and titles without a download",
    async ({ fontWeight }) => {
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

      const letters = createElement("div", { style: { fontWeight } }, await readLetters());
      await new ImageResponse(letters, { fonts: satoriFonts }).arrayBuffer();

      expect(
        downloads,
        "A card loses each letter whose font fails to download. Add its font to core's satori-fonts.",
      ).toStrictEqual([]);
    },
  );
});
