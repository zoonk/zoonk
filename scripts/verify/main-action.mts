import { type Finding } from "./checks.mts";
import { type PageWords } from "./words.mts";

/**
 * A screen's one main action is pinned in its bottom bar: a screen without it there fails, and
 * another filled button in the page is a lead.
 */
export function placeFindings(page: PageWords, surface?: { app: string; path: string }): Finding[] {
  const signIn =
    surface?.app === "api" &&
    /^\/auth\/[^/]+\/(?:login(?:\/expired)?|otp|setup)(?:\/company)?\/?(?:[?#]|$)/u.test(
      surface.path,
    );

  if (page.kind === "marketing" || signIn) {
    return [];
  }

  if (page.kind === "app" && page.unpinned) {
    return [
      {
        check: "R2 main action pinned",
        level: "fail",
        message: `"${page.unpinned}" is the screen's main action and isn't in the bottom bar`,
      },
    ];
  }

  const inline = page.kind === "app" ? (page.primaryOutsideBar ?? []) : [];

  return [
    ...inline.map((label) => ({
      check: "R2 primary action in page",
      level: "warn" as const,
      message: `"${label}" has the primary fill in main, outside the bottom bar, an overlay or a notice`,
    })),
    ...(page.actionPinned === false && !inline.includes(page.action ?? "")
      ? [
          {
            check: "R2 main action pinned",
            level: "warn" as const,
            message: `"${page.action ?? ""}" is the screen's one main action and isn't pinned in the bottom bar`,
          },
        ]
      : []),
  ];
}
