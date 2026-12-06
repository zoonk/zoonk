import { Response as PageResponse, fetch } from "undici";
import { describe, expect, it, vi } from "vitest";
import { readPage } from "./read-page";
import type * as Undici from "undici";

// The network is the boundary: a test never reaches FIPI.
vi.mock("undici", async (importOriginal) => ({
  ...(await importOriginal<typeof Undici>()),
  fetch: vi.fn(),
}));

const PAGE_URL = "https://fipi.ru/ege/demoversii-specifikacii-kodifikatory";

function serve({ body, contentType }: { body: string | Uint8Array; contentType: string }) {
  vi.mocked(fetch).mockResolvedValue(
    new PageResponse(body, { headers: { "content-type": contentType } }),
  );
}

describe(readPage, () => {
  it("keeps where a download button leads, after the heading that names its file", async () => {
    serve({
      body: `<!doctype html><html><body>
        <nav><a href="/ege/normativno-pravovye-dokumenty">Нормативно-правовые документы</a></nav>
        <div>Единый государственный экзамен по физике</div>
        <ul><li>Демонстрационный вариант</li><li>Кодификатор</li><li>Спецификация</li></ul>
        <a href="https://doc.fipi.ru/ege/demoversii-specifikacii-kodifikatory/2027/fi_11_2027.zip"><span>Скачать</span></a>
        <img src="https://static.tildacdn.com/photo.jpg" alt="">
      </body></html>`,
      contentType: "text/html; charset=utf-8",
    });

    const reading = await readPage(PAGE_URL);

    expect(reading.kind).toBe("page");

    const text = reading.kind === "page" ? reading.text : "";
    const heading = text.indexOf("Единый государственный экзамен по физике");

    const button = text.indexOf(
      "[Скачать](https://doc.fipi.ru/ege/demoversii-specifikacii-kodifikatory/2027/fi_11_2027.zip)",
    );

    expect(heading).toBeGreaterThanOrEqual(0);
    expect(button).toBeGreaterThan(heading);
    expect(text).toContain("(https://fipi.ru/ege/normativno-pravovye-dokumenty)");
    expect(text).not.toContain("tildacdn");
  });

  it("says an address is a file, not a page with links", async () => {
    serve({ body: new Uint8Array([80, 75, 3, 4]), contentType: "application/zip" });

    await expect(readPage("https://doc.fipi.ru/ege/fi_11_2027.zip")).resolves.toStrictEqual({
      contentType: "application/zip",
      kind: "file",
      url: "https://doc.fipi.ru/ege/fi_11_2027.zip",
    });
  });

  it("keeps a picture's download link and resolves links from the page's base", async () => {
    serve({
      body: `<html><head><base href="/archives/"></head><body>
        <h2>Physics paper</h2>
        <a href="physics.pdf"><img src="/icons/pdf.png" alt="Download"></a>
      </body></html>`,
      contentType: "text/html",
    });

    const reading = await readPage("https://board.example.org/exams/index.html");

    expect(reading.kind === "page" && reading.text).toContain(
      "[Download](https://board.example.org/archives/physics.pdf)",
    );
  });
});
