import { describe, expect, it } from "vitest";
import { fitBeside, pickCoursePages } from "../draft-asks/_utils/course-pages";
import { type SourcePage, listSections, orderPages } from "./order-pages";
import { splitAtHeadings, takeParts } from "./page-parts";
import { toOutline } from "./to-outline";

const SITE = "https://marlowick.example/learn";

const page = (path: string, links: string[] = [], text = path): SourcePage => ({
  id: path,
  links: links.map((link) => `${SITE}/${link}`),
  text,
  title: path,
  url: `${SITE}/${path}`,
});

const toIds = (pages: readonly SourcePage[]) => pages.map(({ id }) => id);

const LONG = "Start here.\n\n## Draft it\n\nOne.\n\n## Send it\n\nTwo.\n\n## Check it\n\nThree.";

describe("a course suggested from a company's pages", () => {
  it("follows the company's own list, however the pages were read", () => {
    const pages = [
      page("invoices/send"),
      page("invoices/draft"),
      page("invoices", ["invoices/draft", "invoices/send"]),
      page("taxes/file"),
      page("taxes", ["taxes/set-up", "taxes/file"]),
      page("taxes/set-up"),
      page("changelog"),
    ];

    const ordered = orderPages(pages);

    expect(ordered.map(({ id }) => id)).toStrictEqual([
      "invoices",
      "invoices/draft",
      "invoices/send",
      "taxes",
      "taxes/set-up",
      "taxes/file",
      "changelog",
    ]);

    expect(listSections({ base: SITE, pages: ordered })).toMatchObject([
      { address: `${SITE}/invoices`, pageIds: ["invoices/draft", "invoices/send"] },
      { address: `${SITE}/taxes`, pageIds: ["taxes/set-up", "taxes/file"], title: "taxes" },
    ]);
  });

  it("follows the menu every page repeats, and never a link in what a page says", () => {
    const menu = ["guide/open", "guide/fill", "guide/fill/paper", "guide/print"];
    const guide = menu.map((path) => page(path, menu)).toReversed();
    const news = [page("news/may", ["news/april"]), page("news/april"), page("news/march")];
    const index = page("guide", ["guide/open", "guide/print"]);

    expect(orderPages([...news, ...guide, index]).map(({ id }) => id)).toStrictEqual([
      "guide",
      ...menu,
      "news/may",
      "news/april",
      "news/march",
    ]);
  });

  it("believes the menu every page repeats over a list only one of them has", () => {
    const menu = ["guide/open", "guide/fill", "guide/print"];
    const index = page("guide", ["guide/print", "guide/open", "guide/fill"]);
    const pages = [index, ...menu.toReversed().map((path) => page(path, menu))];

    expect(orderPages(pages).map(({ id }) => id)).toStrictEqual(["guide", ...menu]);
  });

  it("gives a lesson its own part of a page that says a heading twice", () => {
    const text = "## Run\n\nFirst.\n\n## Check\n\nIt ran.\n\n## Run\n\nSecond.";
    const names = splitAtHeadings(text).map(({ name }) => name);

    expect(takeParts(text, names.slice(2))).toBe("## Run\n\nSecond.");
    expect(takeParts(text, names.slice(0, 2))).toBe("## Run\n\nFirst.\n\n## Check\n\nIt ran.");
  });

  it("keeps every page once, in order, with a split page whole between its lessons", () => {
    const pages = [page("draft"), page("long", [], LONG), page("forgotten"), page("news")];
    const lesson = { from: "", to: "" };

    const outline = toOutline({
      pages,
      suggested: {
        chapters: [
          {
            lessons: [
              { ...lesson, from: "2.3", page: 2, title: "Send it" },
              { ...lesson, from: "2.1", page: 2, title: "Draft it" },
            ],
            title: "Send",
          },
          {
            lessons: [
              { ...lesson, page: 1, title: "First" },
              { ...lesson, page: 1, title: "First again" },
              { ...lesson, page: 9, title: "From nowhere" },
            ],
            title: "Start",
          },
        ],
        icon: "receipt",
        leftOut: [{ page: 4, why: "Only news" }],
        line: "",
        needs: "",
        pictures: [
          { page: 2, picture: 1 },
          { page: 9, picture: 2 },
        ],
        title: "Invoices",
      },
    });

    const lessons = outline.chapters.flatMap((chapter) => chapter.lessons);

    expect(lessons.map(({ pageId, parts, title }) => ({ pageId, parts, title }))).toStrictEqual([
      { pageId: "draft", parts: [], title: "First" },
      { pageId: "long", parts: ["", "Draft it"], title: "Draft it" },
      { pageId: "long", parts: ["Send it", "Check it"], title: "Send it" },
      { pageId: "forgotten", parts: [], title: "forgotten" },
    ]);

    expect(outline.leftOut).toStrictEqual([{ id: "news", title: "news", why: "Only news" }]);
    expect(outline.pictures).toStrictEqual([{ pageId: "long", picture: 1 }]);
  });

  it("makes a lesson of an introduction only when it's given one, and never says it's left out", () => {
    const pages = [page("guide"), page("guide/open"), page("guide/fill")];
    const lesson = { from: "", to: "" };

    const suggest = (taught: number[], left: number[] = []) =>
      toOutline({
        intro: "guide",
        pages,
        suggested: {
          chapters: [
            {
              lessons: taught.map((number) => ({ ...lesson, page: number, title: `Do ${number}` })),
              title: "Start",
            },
          ],
          icon: "receipt",
          leftOut: left.map((number) => ({ page: number, why: "It only introduces the course" })),
          line: "",
          needs: "",
          pictures: [],
          title: "Guide",
        },
      });

    const titles = (outline: ReturnType<typeof suggest>) =>
      outline.chapters.flatMap(({ lessons }) => lessons.map(({ title }) => title));

    expect(titles(suggest([1, 2, 3]))).toStrictEqual(["Do 1", "Do 2", "Do 3"]);

    for (const outline of [suggest([2, 3]), suggest([2, 3], [1])]) {
      expect(titles(outline)).toStrictEqual(["Do 2", "Do 3"]);
      expect(outline.leftOut).toStrictEqual([]);
    }
  });

  it("takes from the docs linked beside a course only what a lesson needs, and says what it leaves", () => {
    const DOCS = "https://docs.marlowick.example";

    const docs = ["limits", "key", "webhooks"].map((path) => ({
      ...page(path),
      url: `${DOCS}/${path}`,
    }));

    const draft = { ...page("invoices/draft"), links: [`${DOCS}/key`] };
    const handout = { ...page("handout"), url: null };

    const course = [page("invoices"), draft, page("invoices/send")];
    const others = [page("taxes/set-up"), page("taxes/file")];

    const picked = pickCoursePages(
      [
        { base: SITE, documentId: "academy", pages: [...course, ...others] },
        { base: DOCS, documentId: "docs", pages: docs },
        { base: null, documentId: "file", pages: [handout] },
      ],
      `${SITE}/invoices`,
    );

    expect(toIds(picked.pages)).toStrictEqual([...toIds(course), "handout"]);
    expect(toIds(fitBeside(picked, 80))).toStrictEqual(toIds(docs));
    expect(toIds(fitBeside(picked, 5))).toStrictEqual(["key"]);

    const outline = toOutline({
      beside: picked.beside,
      intro: "invoices",
      pages: picked.pages,
      suggested: {
        chapters: [
          {
            lessons: [6, 2, 3, 4].map((number) => ({
              from: "",
              page: number,
              title: `Do ${number}`,
              to: "",
            })),
            title: "Send",
          },
        ],
        icon: "receipt",
        leftOut: [{ page: 5, why: "The course shows it" }],
        line: "",
        needs: "",
        pictures: [],
        title: "Invoices",
      },
    });

    expect(
      outline.chapters.flatMap(({ lessons }) => lessons.map(({ pageId }) => pageId)),
    ).toStrictEqual(["key", "invoices/draft", "invoices/send", "handout"]);

    expect(outline.leftOut).toStrictEqual([
      { id: "limits", title: "limits", why: "The course shows it" },
      { id: "webhooks", title: "webhooks", why: "" },
    ]);
  });
});
