import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { extname, isAbsolute, relative } from "node:path";

export const SIDES = ["before", "after"] as const;
export type Side = (typeof SIDES)[number];

export const VIDEO_EXTENSIONS = new Set([".mov", ".mp4", ".webm"]);

/**
 * A picture `pnpm pr:capture` took, named by where it saved it: `<viewport>/<scheme>/<name>.png`
 * for a shot and `<viewport>/<scheme>.<mp4|webm>` for a video. `file` is relative to the side's
 * folder, with forward slashes, since Markdown links use it.
 */
export type Shot = {
  file: string;
  kind: "shot" | "video";
  name: string;
  scheme: string;
  viewport: string;
};

/** Lowercase letters and digits joined by hyphens: safe as a file name and inside a Markdown link. */
export function fileName(text: string): string {
  return text
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .replaceAll(/^-|-$/gu, "");
}

function pathWithin(from: string, path: string): string {
  const inside = relative(from, path);
  const shown = inside.startsWith("..") || isAbsolute(inside) ? path : inside || ".";
  return shown.replaceAll("\\", "/");
}

export function displayPath(path: string): string {
  return pathWithin(process.cwd(), path);
}

export function pathShotName(path: string): string {
  return fileName(new URL(path, "http://localhost").pathname) || "home";
}

function shotOf(file: string): Shot | undefined {
  const parts = file.split("/");
  const extension = extname(file);

  if (parts.length === 3 && extension === ".png") {
    const [viewport = "", scheme = "", name = ""] = parts;
    return { file, kind: "shot", name: name.slice(0, -extension.length), scheme, viewport };
  }

  if (parts.length === 2 && VIDEO_EXTENSIONS.has(extension)) {
    const [viewport = "", video = ""] = parts;
    const scheme = video.slice(0, -extension.length);
    return { file, kind: "video", name: "Video", scheme, viewport };
  }

  return undefined;
}

/** The pictures a side's folder holds, in path order. */
export async function readShots(folder: string): Promise<Shot[]> {
  if (!existsSync(folder)) {
    return [];
  }

  const entries = await readdir(folder, { recursive: true });

  return entries
    .map((entry) => entry.replaceAll("\\", "/"))
    .toSorted((left, right) => left.localeCompare(right))
    .flatMap((file) => shotOf(file) ?? []);
}

export type Sides = Partial<Record<Side, Shot[]>>;

type Pair = Partial<Record<Side, Shot>> & { name: string; row: string; screen: string };

const SIDE_LABEL: Record<Side, string> = { after: "After", before: "Before" };

function screenOf(shot: Shot): string {
  return `${shot.viewport} · ${shot.scheme}`;
}

function rowOf(shot: Shot): string {
  return shot.kind === "shot" ? `${shot.name} · ${screenOf(shot)}` : screenOf(shot);
}

export function pairShots(sides: Sides, kind: Shot["kind"]): Pair[] {
  const pairs = new Map<string, Pair>();

  for (const side of ["after", "before"] as const) {
    for (const shot of sides[side] ?? []) {
      if (shot.kind === kind) {
        const row = rowOf(shot);
        const screen = screenOf(shot);
        pairs.set(row, { name: shot.name, row, screen, ...pairs.get(row), [side]: shot });
      }
    }
  }

  return [...pairs.values()];
}

/** Links, relative to the repository, to what a reviewer sees of one pair. */
type PairLinks = { after?: string; before?: string; focus?: string; screen?: string };

/**
 * The zoomed sheet of each pair first, since that is where a reviewer spots the change, then the
 * whole screens with the changed places outlined, folded away when every pair has its sheet.
 */
function pairsBody({ label, pairs }: { label: string; pairs: PairLinks[] }): string[] {
  const sheets = pairs.flatMap(({ focus, screen }) =>
    focus
      ? [
          ...(screen && pairs.length > 1 ? [`**${screen}**`, ""] : []),
          `![What changed on ${[label, screen].filter(Boolean).join(" · ")}, before beside after](${focus})`,
          "",
        ]
      : [],
  );

  const image = (side: Side, pair: PairLinks) => {
    const link = pair[side];
    const name = [label, pair.screen].filter(Boolean).join(" · ");
    return link ? `![${SIDE_LABEL[side]}: ${name}](${link})` : "–";
  };

  const withScreens = pairs.some(({ screen }) => screen);

  const table = [
    withScreens ? "| | Before | After |" : "| Before | After |",
    withScreens ? "| --- | --- | --- |" : "| --- | --- |",
    ...pairs.map((pair) =>
      withScreens
        ? `| ${pair.screen ?? ""} | ${image("before", pair)} | ${image("after", pair)} |`
        : `| ${image("before", pair)} | ${image("after", pair)} |`,
    ),
    "",
  ];

  const folded = pairs.every(({ focus }) => focus);

  return folded
    ? [
        ...sheets,
        "<details>",
        "<summary>Whole screens, what changed outlined</summary>",
        "",
        ...table,
        "</details>",
        "",
      ]
    : [...sheets, ...table];
}

function panel({ body, open, summary }: { body: string[]; open: boolean; summary: string }) {
  return [
    open ? "<details open>" : "<details>",
    `<summary>${summary}</summary>`,
    "",
    ...body,
    "</details>",
    "",
  ];
}

/** A panel for one pair taken outside pr:capture, such as Apple or Android screenshots. */
export function pairPanel({
  after,
  before,
  focus,
  label,
  note,
}: {
  after: string;
  before: string;
  focus?: string;
  label: string;
  note?: string;
}): string[] {
  return panel({
    body: [...(note ? [note, ""] : []), ...pairsBody({ label, pairs: [{ after, before, focus }] })],
    open: false,
    summary: `${label}: say what changed here`,
  });
}

/** Each video stands alone in its paragraph: GitHub plays a video only there. */
export function renderMedia({
  pictures = new Map(),
  root,
  sides,
  unchanged = new Set(),
}: {
  /** By pair row, the sheet and outlined shots made from it, relative to `root`. */
  pictures?: ReadonlyMap<string, { after: string; before: string; focus: string }>;
  root: string;
  sides: Sides;
  unchanged?: ReadonlySet<string>;
}): { attachments: string[]; markdown: string } {
  const link = (side: Side, shot: Shot) => `${root}/${side}/${shot.file}`;
  const shots = pairShots(sides, "shot").filter((pair) => !unchanged.has(pair.row));
  const videos = pairShots(sides, "video");

  const linksOf = (pair: Pair): PairLinks => {
    const made = pictures.get(pair.row);

    const shotLink = (side: Side) => {
      const shot = pair[side];
      return shot && (made ? `${root}/${made[side]}` : link(side, shot));
    };

    return {
      after: shotLink("after"),
      before: shotLink("before"),
      focus: made && `${root}/${made.focus}`,
      screen: pair.screen,
    };
  };

  const screens = [...Map.groupBy(shots, (pair) => pair.name)].map(([name, pairs]) => ({
    links: pairs.map((pair) => linksOf(pair)),
    name,
  }));

  const screenPanels = screens.map(({ links, name }) => ({
    body: pairsBody({ label: name, pairs: links }),
    summary: name,
  }));

  const videoPanels = videos.map((pair) => ({
    body: SIDES.flatMap((side) => {
      const shot = pair[side];
      return shot ? [`**${SIDE_LABEL[side]}**`, "", `![](${link(side, shot)})`, ""] : [];
    }),
    summary: `${pair.name} · ${pair.screen}`,
  }));

  const panels = [...screenPanels, ...videoPanels].flatMap(({ body, summary }, index) =>
    panel({ body, open: index === 0, summary }),
  );

  const attachments = [
    ...screens.flatMap(({ links }) =>
      links.flatMap(({ after, before, focus }) =>
        [focus, before, after].flatMap((file) => file ?? []),
      ),
    ),
    ...videos.flatMap((pair) =>
      SIDES.flatMap((side) => {
        const shot = pair[side];
        return shot ? [link(side, shot)] : [];
      }),
    ),
  ];

  return { attachments, markdown: ["### Before and after", "", ...panels].join("\n") };
}
