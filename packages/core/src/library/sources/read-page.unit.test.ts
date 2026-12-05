import { describe, expect, it } from "vitest";
import { readPageLinks } from "./read-page";

const PAGE_URL = "https://fipi.ru/ege/demoversii-specifikacii-kodifikatory";

function htmlPage(body: string) {
  return {
    bytes: new TextEncoder().encode(`<!doctype html><html><body>${body}</body></html>`),
    charset: "utf8",
    contentType: "text/html",
    url: PAGE_URL,
  };
}

describe(readPageLinks, () => {
  it("keeps where a download button leads, after the heading that names its file", async () => {
    const reading = await readPageLinks(
      htmlPage(`
        <nav><a href="/ege/normativno-pravovye-dokumenty">Нормативно-правовые документы</a></nav>
        <div>Единый государственный экзамен по физике</div>
        <ul><li>Демонстрационный вариант</li><li>Кодификатор</li><li>Спецификация</li></ul>
        <a href="https://doc.fipi.ru/ege/demoversii-specifikacii-kodifikatory/2027/fi_11_2027.zip"><span>Скачать</span></a>
        <img src="https://static.tildacdn.com/photo.jpg" alt="">
      `),
    );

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
    const reading = await readPageLinks({
      bytes: new Uint8Array([80, 75, 3, 4]),
      charset: null,
      contentType: "application/zip",
      url: "https://doc.fipi.ru/ege/fi_11_2027.zip",
    });

    expect(reading).toStrictEqual({
      contentType: "application/zip",
      kind: "file",
      url: "https://doc.fipi.ru/ege/fi_11_2027.zip",
    });
  });
});
