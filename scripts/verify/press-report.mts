import { relative } from "node:path";
import { chromium } from "@playwright/test";
import { type LoadReport } from "./measure.mts";
import { type ViewportName } from "./viewports.mts";

/** A phone, a tablet and a laptop: where a press's faults have shown so far. */
export const PRESS_VIEWPORTS: readonly ViewportName[] = ["phone", "tablet", "laptop"];

/**
 * Headless Chromium hides scrollbars, and on macOS draws them over the page, so a scroll lock that
 * takes the scrollbar away would never show. This one draws classic scrollbars, as Windows and a
 * Mac with a mouse do, so a press that adds or removes one moves the page here too.
 */
export async function launchPressBrowser() {
  return chromium.launch({
    args: ["--disable-features=OverlayScrollbar"],
    ignoreDefaultArgs: ["--hide-scrollbars"],
  });
}

/** Per page and size: how many presses, what was only held and why, and each failing press with its pictures. */
export function pressSection(
  loads: Pick<LoadReport, "path" | "pressRecords" | "viewport" | "walk">[],
  out: string,
): string[] {
  const walked = loads.filter((load) => load.walk?.presses);

  if (walked.length === 0) {
    return [];
  }

  return [
    "## Presses",
    "",
    "Every control that stays on the page was pressed and undone: choices, switches, tabs, disclosures, menus with each of their rows, dialogs and panel toggles. Other buttons were pressed too, one of each kind, to see what they open; what opened is pictured in each page's `opened.png`, once per run, to be looked at. Writes are aborted, so nothing is saved or generated, and what opens with a list it asks for by POST shows that list as failed. Links and submit buttons are only held (hovered and pressed with the click swallowed). A still picture can't show a press, so this is what covers one. In each picture the pressed control is outlined in dashed blue and what moved in red, before and after the press.",
    "",
    ...walked.flatMap((load) => {
      const coverage = load.walk?.presses;
      const records = load.pressRecords ?? [];

      if (!coverage) {
        return [];
      }

      const opened = load.walk?.opened ?? [];

      const held = [
        coverage.held.link.length > 0 ? `${coverage.held.link.length} that leave the page` : "",
        coverage.held.submit.length > 0
          ? `submit buttons (send a form): ${coverage.held.submit.join(", ")}`
          : "",
        coverage.held.missed.length > 0
          ? `not pressed, no longer on the page when their turn came: ${coverage.held.missed.join(", ")}`
          : "",
        coverage.held.sent.length > 0
          ? `pressed but sent a request the walk blocked, so not judged (it may save or start a model call): ${coverage.held.sent.join(", ")}`
          : "",
        coverage.held.button.length > 0
          ? `buttons that opened nothing, or one of a kind already pressed: ${coverage.held.button.join(", ")}`
          : "",
      ].filter(Boolean);

      return [
        `### ${load.path} · ${load.viewport}: ${coverage.pressed.length} pressed, ${records.length} failing`,
        "",
        ...(coverage.pressed.length > 0
          ? [`Pressed: ${[...new Set(coverage.pressed)].join(", ")}.`, ""]
          : []),
        ...(opened.length > 0
          ? [
              `Opened: ${opened.map(({ files, how }) => `${how} (${files.map((file) => `\`${relative(out, file)}\``).join(", ")})`).join("; ")}.`,
              "",
            ]
          : []),
        ...(held.length > 0 ? [`Not judged: ${held.join("; ")}.`, ""] : []),
        ...records.flatMap((record) => [
          `- **${record.control}**`,
          ...record.faults.map((fault) => `  - ${fault}`),
          ...record.pictures.map((picture) =>
            "file" in picture
              ? `  - Saved the ${picture.name} picture to \`${relative(out, picture.file)}\``
              : `  - Could not take the ${picture.name} picture. ${picture.error.replaceAll(/\s+/gu, " ").trim()}`,
          ),
        ]),
        ...(records.length > 0 ? [""] : []),
      ];
    }),
  ];
}
