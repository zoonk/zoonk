import { type LearnAdapters, LearnProvider } from "@zoonk/learn/learn-provider";
import { keepMindMapPlace } from "@zoonk/learn/mind-maps/mind-map-resume";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { TestIntl, render } from "../_test-utils/render";
import { MapReview, type MapReviewActions } from "../mind-maps/map-review";
import { type DeckSlide } from "../mind-maps/mind-map-deck";

const ADAPTERS: LearnAdapters = {
  analytics: { track: vi.fn() },
  linkComponent: ({ children, href }) => <a href={href}>{children}</a>,
  loadCountries: async () => [],
  routes: {
    buddy: "/buddy",
    journey: "/plan",
    signUp: "/login",
    speaking: "/speaking",
    today: "/today",
    upgrade: "/plus",
  },
};

function lessonSlide(chapterTitle: string): Extract<DeckSlide, { kind: "lesson" }> {
  return {
    chapterId: crypto.randomUUID(),
    chapterTitle,
    kind: "lesson",
    lessonId: crypto.randomUUID(),
  };
}

function review({
  blockId,
  deck,
  lessonMaps,
}: {
  blockId: string;
  deck: DeckSlide[];
  lessonMaps: MapReviewActions["lessonMaps"];
}) {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <MapReview
        actions={{
          continueSession: async () => true,
          finish: async () => ({ status: "failed" }),
          lessonMaps,
          save: async () => true,
        }}
        block={{ id: blockId, status: "active" }}
        deck={deck}
        exitHref="/today"
        hrefs={{ chapter: "/chapters", exit: "/today", lesson: "/learn" }}
        lessons={{}}
        place={null}
        saved={[]}
      />
    </LearnProvider>
  );
}

describe("map review", () => {
  it("pans a zoomed chapter map with the arrow keys", async () => {
    const before = location.href;
    const blockId = crypto.randomUUID();

    const url =
      "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='1024' height='1024'/>";

    const deck: DeckSlide[] = [
      {
        chapterId: crypto.randomUUID(),
        image: { height: 1024, thumbnailUrl: url, url, width: 1024 },
        kind: "chapter",
        outline: {
          branches: [],
          centralIdea: "Nucleus",
          comparison: null,
          summary: "Atoms",
          title: "Inside the atom",
        },
        title: "Atoms",
      },
    ];

    onTestFinished(() => {
      history.replaceState(null, "", before);
      keepMindMapPlace({ blockId }, null);
    });

    render(review({ blockId, deck, lessonMaps: async () => null }));

    await page.getByRole("button", { name: /Inside the atom/u }).click();
    const picture = page.getByRole("dialog").getByRole("img");

    await expect.element(picture).toBeVisible();

    await userEvent.keyboard("++");
    const center = picture.element().getBoundingClientRect();
    await userEvent.keyboard("{ArrowDown}{ArrowRight}");
    const moved = picture.element().getBoundingClientRect();

    expect(moved.top).toBeLessThan(center.top);
    expect(moved.left).toBeLessThan(center.left);
  });

  it("loads the nearest remaining map after two chapters no longer have their maps", async () => {
    const third = lessonSlide("Third chapter");
    const blockId = crypto.randomUUID();
    const deck = [lessonSlide("First chapter"), lessonSlide("Second chapter"), third];

    const lessonMaps = vi.fn<MapReviewActions["lessonMaps"]>(async (chapterId) =>
      chapterId === third.chapterId
        ? [
            {
              lessonId: third.lessonId,
              map: { ideas: [{ text: "The remaining map." }], shape: "hub" },
              position: 1,
              saved: false,
              title: "Third lesson",
            },
          ]
        : [],
    );

    const before = location.href;
    render(review({ blockId, deck, lessonMaps }));

    try {
      await expect.element(page.getByText("The remaining map.")).toBeVisible();
    } finally {
      history.replaceState(null, "", before);
      keepMindMapPlace({ blockId }, null);
    }
  });

  it("resumes the saved slide when a bare review address hydrates", async () => {
    const blockId = crypto.randomUUID();
    const deck = [lessonSlide("First chapter"), lessonSlide("Previously read chapter")];
    const last = deck[1];

    if (!last) {
      throw new Error("Missing the saved slide");
    }

    const before = location.href;
    const container = document.createElement("div");
    const ui = <TestIntl>{review({ blockId, deck, lessonMaps: async () => null })}</TestIntl>;
    keepMindMapPlace({ blockId }, last);
    container.innerHTML = renderToString(ui);
    document.body.append(container);
    const root = hydrateRoot(container, ui);

    try {
      await expect
        .element(page.getByText(last.chapterTitle, { exact: true }).first())
        .toBeVisible();

      expect(new URL(location.href).searchParams.get("lesson")).toBe(last.lessonId);
    } finally {
      root.unmount();
      container.remove();
      history.replaceState(null, "", before);
      keepMindMapPlace({ blockId }, null);
    }
  });
});
