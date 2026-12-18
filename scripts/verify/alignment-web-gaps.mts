import {
  type AlignmentFinding,
  type Capture,
  type CaptureElement,
  configurationName,
  pageOf,
} from "./alignment-capture.mts";

/**
 * Main, Apple and Android are one product, so a native screen leaves the room main's does between
 * its texts. A native capture is judged against the web's capture of its screen (its page, size,
 * language and text size) in the same run: the texts both show, read top to bottom, and each gap
 * between two that are neighbors on both, from the first one's line box to the next one's.
 */

/** How far a gap may differ from main's: a line box's own leading differs that much between them. */
export const WEB_GAP_TOLERANCE = 6;

/** A text that wraps to another number of lines on one platform has another bottom: not compared. */
const SAME_LINES = 8;

const TEXT_PARTS = new Set<CaptureElement["part"]>([
  "label",
  "lead",
  "note",
  "section-text",
  "text",
  "value",
]);

type Line = { text: string; top: number; bottom: number; left: number };

/** One text both captures show: its line on the web and on the native screen, and their places. */
type Pair = { web: Line; native: Line; webIndex: number; nativeIndex: number };

function words(text: string) {
  return text.normalize("NFKC").toLowerCase().replaceAll(/\s+/gu, " ").trim();
}

function isShownText(element: CaptureElement) {
  return (
    TEXT_PARTS.has(element.part) &&
    !element.piece.endsWith("bar") &&
    // Words only a screen reader hears are drawn one pixel wide, or not at all.
    Array.isArray(element.ink) &&
    element.ink[2] > 1 &&
    // A block that reports no words (a readout's figure) still holds its place in the page.
    (words(element.text ?? "") !== "" || element.part === "text")
  );
}

/**
 * Each line's first text, so a row's value beside its label isn't read as another line, and the
 * shortest of texts that start in one place, since the web also reports a row's spoken words.
 */
function linesOf(capture: Capture): Line[] {
  const texts = capture.elements
    .filter((element) => isShownText(element))
    .map(({ bounds: [left, top, , height], text = "" }) => ({
      bottom: top + height,
      left,
      text: words(text),
      top,
    }))
    .toSorted(
      (one, other) =>
        one.top - other.top || one.left - other.left || one.text.length - other.text.length,
    );

  const lines: Line[] = [];

  for (const text of texts) {
    const last = lines.at(-1);
    const middle = (text.top + text.bottom) / 2;
    const onLastLine = last !== undefined && middle > last.top && middle < last.bottom;

    // A bar that names the page once its title scrolls away repeats the title above it.
    if (!onLastLine && last && last.text !== "" && last.text === text.text) {
      lines.pop();
    }

    if (!onLastLine) {
      lines.push(text);
    }
  }

  return lines;
}

/** The same words, or the web's with words only a screen reader hears after them. */
function same(one: Line, other: Line) {
  if (one.text === "" || other.text === "") {
    return false;
  }

  return one.text.startsWith(other.text) || other.text.startsWith(one.text);
}

/** The longest run of texts both show, in order. */
function commonRun(web: Line[], native: Line[]): Pair[] {
  // How many texts both show from each pair of places on: the classic longest common subsequence.
  const after = new Map<string, number>();

  const longest = (webIndex: number, nativeIndex: number) =>
    after.get(`${webIndex} ${nativeIndex}`) ?? 0;

  web.forEach((_, back) => {
    const webIndex = web.length - 1 - back;

    native.forEach((__, nativeBack) => {
      const nativeIndex = native.length - 1 - nativeBack;
      const webLine = web[webIndex];
      const nativeLine = native[nativeIndex];

      const length =
        webLine && nativeLine && same(webLine, nativeLine)
          ? longest(webIndex + 1, nativeIndex + 1) + 1
          : Math.max(longest(webIndex + 1, nativeIndex), longest(webIndex, nativeIndex + 1));

      after.set(`${webIndex} ${nativeIndex}`, length);
    });
  });

  const pairs: Pair[] = [];
  let webIndex = 0;
  let nativeIndex = 0;

  for (;;) {
    const webLine = web[webIndex];
    const nativeLine = native[nativeIndex];

    if (!webLine || !nativeLine) {
      return pairs;
    }

    if (same(webLine, nativeLine)) {
      pairs.push({ native: nativeLine, nativeIndex, web: webLine, webIndex });
      webIndex += 1;
      nativeIndex += 1;
    } else if (longest(webIndex + 1, nativeIndex) >= longest(webIndex, nativeIndex + 1)) {
      webIndex += 1;
    } else {
      nativeIndex += 1;
    }
  }
}

/** A native block that reports no words, alone between two pairs, is the web's next line. */
function withWordless(pairs: Pair[], web: Line[], native: Line[]): Pair[] {
  return pairs.flatMap((pair, index) => {
    const next = pairs[index + 1];
    const nativeLine = native[pair.nativeIndex + 1];
    const webLine = web[pair.webIndex + 1];

    const wordless =
      next &&
      nativeLine?.text === "" &&
      webLine &&
      next.nativeIndex - pair.nativeIndex === 2 &&
      next.webIndex - pair.webIndex >= 2;

    return wordless
      ? [
          pair,
          {
            native: nativeLine,
            nativeIndex: pair.nativeIndex + 1,
            web: webLine,
            webIndex: pair.webIndex + 1,
          },
        ]
      : [pair];
  });
}

function language(capture: Capture) {
  return capture.configuration.locale.split("-")[0];
}

function sameRoom(web: Capture, native: Capture) {
  return (
    web.configuration.size === native.configuration.size &&
    language(web) === language(native) &&
    web.configuration.textScale === native.configuration.textScale
  );
}

/** The gaps both captures let it compare, and the ones that differ from main's. */
function gapLeads(web: Capture, native: Capture) {
  const webLines = linesOf(web);
  const nativeLines = linesOf(native);
  const pairs = withWordless(commonRun(webLines, nativeLines), webLines, nativeLines);
  let compared = 0;

  const findings = pairs.flatMap((above, index): AlignmentFinding[] => {
    const below = pairs[index + 1];

    // Neighbors on both: a text only one platform shows between them would make another gap.
    if (
      !below ||
      below.webIndex !== above.webIndex + 1 ||
      below.nativeIndex !== above.nativeIndex + 1
    ) {
      return [];
    }

    const webHeight = above.web.bottom - above.web.top;
    const nativeHeight = above.native.bottom - above.native.top;

    if (Math.abs(webHeight - nativeHeight) > SAME_LINES) {
      return [];
    }

    const webGap = below.web.top - above.web.bottom;
    const nativeGap = below.native.top - above.native.bottom;
    const measured = nativeGap - webGap;
    compared += 1;

    if (Math.abs(measured) <= WEB_GAP_TOLERANCE) {
      return [];
    }

    return [
      {
        configuration: configurationName(native.configuration),
        detail: `"${above.native.text}" to "${below.native.text}": ${Math.round(nativeGap)} ${native.unit} here, ${Math.round(webGap)} ${web.unit} on the web`,
        level: "fail" as const,
        measured: Math.round(measured * 100) / 100,
        message: `the room between two texts differs from main's by more than ${WEB_GAP_TOLERANCE} (${native.platform})`,
        piece: "page",
        rule: "web-gaps",
        scenario: native.scenario,
        screen: native.screen,
        unit: native.unit,
      },
    ];
  });

  return { compared, findings };
}

function reached(capture: Capture) {
  return capture.reached !== false;
}

/** The web captures a native capture is judged against: of its page, else the run's only page. */
function pairsOf(native: Capture, room: Capture[]) {
  const page = room.filter((web) => pageOf(web.screen) === pageOf(native.screen));

  if (page.length > 0) {
    return page;
  }

  return new Set(room.map((web) => pageOf(web.screen))).size === 1 ? room : [];
}

/** The lead for a native capture whose spacing went unmeasured: no web capture paired with it, or the one that did shares no neighboring texts with it. */
function unpaired(native: Capture, detail: string): AlignmentFinding {
  return {
    configuration: configurationName(native.configuration),
    detail,
    level: "discovery",
    message: "no web capture of this screen to measure its spacing against (web-gaps)",
    piece: "page",
    rule: "web-gaps",
    scenario: native.scenario,
    screen: native.screen,
  };
}

/**
 * Each native capture in `natives` judged against the web's capture of its screen in `captures`:
 * the same page, or the one page the web's captures hold at its size, language and text size (an
 * Android render, named after its test, beside the web's capture of the page it draws). One that no
 * web capture pairs with, or that shares no neighboring texts with it, is a lead, never silently
 * skipped. A capture whose run never reached its
 * screen isn't judged.
 */
export function webGapLeads(natives: Capture[], captures = natives): AlignmentFinding[] {
  const webs = captures.filter((capture) => capture.platform === "web" && reached(capture));

  return natives
    .filter((capture) => capture.platform !== "web" && reached(capture))
    .flatMap((native) => {
      const room = webs.filter((web) => sameRoom(web, native));
      const pages = [...new Set(room.map((web) => pageOf(web.screen)))];
      const paired = pairsOf(native, room);

      if (paired.length === 0) {
        return [
          unpaired(
            native,
            pages.length === 0
              ? "no web capture at its size, language and text size"
              : `the web's captures hold ${pages.join(", ")}, none of them this screen`,
          ),
        ];
      }

      const judged = paired.map((web) => gapLeads(web, native));

      // A web page that shares no neighboring texts with it isn't its screen, or tells nothing.
      return judged.some(({ compared }) => compared > 0)
        ? judged.flatMap(({ findings }) => findings)
        : [
            unpaired(
              native,
              `it shares no neighboring texts with ${paired.map((web) => pageOf(web.screen)).join(", ")}`,
            ),
          ];
    });
}
