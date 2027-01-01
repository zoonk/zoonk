import "server-only";
import { chunk } from "@zoonk/utils/chunk";
import { safeAsync } from "@zoonk/utils/error";
import { type Video, readVideoAddress, toPlayerAddress } from "@zoonk/utils/video-address";
import sharp from "sharp";
import { z } from "zod";
import { fetchDocument } from "../../../library/sources/fetch-document";
import { type Said, readCaptions, toWholeSentences } from "./captions";

const DEADLINE_MS = 20_000;
/** A stream's list of an hour's files, and far more than half a minute of captions. */
const MAX_TEXT_BYTES = 200_000;
const MAX_PICTURE_BYTES = 4_194_304;
/** Half an hour of captions, at Mux's 30 seconds a file. */
const MOST_CAPTION_FILES = 60;
const AT_ONCE = 12;

/** As wide as the widest screen of a lesson draws one, twice over. */
const STILL_WIDTH = 1600;
/** Enough to tell two screens apart, and nothing of who talks over them. */
const GLANCE = { height: 27, width: 48 };
const GLANCE_WIDTH = 192;
/** A lighter or darker spot of a glance than this is another thing there. */
const SPOT_CHANGE = 14;
/** Less of the screen than this is a pointer, or the face of who talks. */
const SCREEN_CHANGE = 0.03;
/** Past this a model looks at more than it can tell apart, and each picture is paid for. */
const MOST_STILLS = 20;
/** Into what's said, when what it's about is on the screen and isn't pressed yet. */
const INTO_WORDS = 0.5;

const isSecure = (target: URL) => target.protocol === "https:";

async function readText(url: string): Promise<string | null> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- A video without captions still plays, so its lesson is written without them.
  const { data } = await safeAsync(() =>
    fetchDocument(url, {
      allowRedirect: isSecure,
      deadlineMs: DEADLINE_MS,
      maxBytes: MAX_TEXT_BYTES,
    }),
  );

  return data ? new TextDecoder().decode(data.bytes) : null;
}

async function readPicture(url: string): Promise<Uint8Array | null> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- A still that doesn't open is left out, as a page's picture is.
  const { data } = await safeAsync(() =>
    fetchDocument(url, {
      allowRedirect: isSecure,
      deadlineMs: DEADLINE_MS,
      maxBytes: MAX_PICTURE_BYTES,
    }),
  );

  return data?.contentType.startsWith("image/") ? data.bytes : null;
}

async function mapInTurn<Item, Result>(
  items: readonly Item[],
  read: (item: Item) => Promise<Result>,
): Promise<Result[]> {
  const results: Result[] = [];

  for (const some of chunk(items, AT_ONCE)) {
    // oxlint-disable-next-line no-await-in-loop -- The next few wait for these, so no host gets them all at once.
    results.push(...(await Promise.all(some.map((item) => read(item)))));
  }

  return results;
}

const TRACK = /^#EXT-X-MEDIA:.*TYPE=SUBTITLES.*$/gmu;

const readField = (line: string, name: string) =>
  new RegExp(`[:,]${name}="(?<value>[^"]*)"`, "u").exec(line)?.groups?.value;

/** What's said in it, from the captions its stream carries: the reader's language's, else the first. */
async function readStreamCaptions(stream: string, language: string): Promise<Said[]> {
  const master = (await readText(stream)) ?? "";
  const tracks = master.match(TRACK) ?? [];

  const track =
    tracks.find((line) => readField(line, "LANGUAGE")?.split("-")[0] === language) ?? tracks[0];

  const uri = track && readField(track, "URI");
  const playlist = uri && URL.canParse(uri, stream) ? new URL(uri, stream).href : null;
  const listed = playlist && (await readText(playlist));

  const files = (listed ?? "")
    .split(/\r?\n/u)
    .filter((line) => line.trim() && !line.startsWith("#"))
    .slice(0, MOST_CAPTION_FILES)
    .map((file) => new URL(file, playlist ?? stream).href);

  const texts = await mapInTurn(files, readText);
  return readCaptions(texts.filter((text) => text !== null).join("\n\n"));
}

async function readGlance(bytes: Uint8Array): Promise<Uint8Array | null> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- As one that doesn't open.
  const { data } = await safeAsync(() =>
    sharp(bytes)
      .resize({ ...GLANCE, fit: "fill" })
      .grayscale()
      .raw()
      .toBuffer(),
  );

  return data;
}

function countChange(one: Uint8Array, other: Uint8Array): number {
  const changed = one.reduce(
    (count, spot, index) => count + Number(Math.abs(spot - (other[index] ?? 0)) > SPOT_CHANGE),
    0,
  );

  return changed / one.length;
}

/** A moment of a video, with what's on the screen then and what's said until the next. */
type Moment = Said & { at: number };

/**
 * The moments where the screen shows something else, with all that's said while it does. With more
 * than a model should look at, the ones that change least go.
 */
function keepChanges(seen: readonly { glance: Uint8Array; said: Said }[]): Moment[] {
  const changes = seen.map(({ glance, said }, index) => ({
    change: index === 0 ? 1 : countChange(glance, seen[index - 1]?.glance ?? glance),
    said,
  }));

  const least = changes
    .map(({ change }) => change)
    .toSorted((one, other) => other - one)
    .at(MOST_STILLS - 1);

  const kept: Moment[] = [];

  for (const { change, said } of changes) {
    const last = kept.at(-1);

    if (last && (change < SCREEN_CHANGE || change < (least ?? 0) || kept.length >= MOST_STILLS)) {
      last.end = said.end;
      last.words = `${last.words} ${said.words}`;
    } else {
      kept.push({ ...said, at: said.start + INTO_WORDS });
    }
  }

  return kept;
}

type Keep = (picture: Uint8Array) => Promise<string | null>;
type Still = Said & { pictureId: string };

/** The picture of any second of a video, for a host that gives one. */
const toStillAddress = ({ host, id }: Video, { at, width }: { at: number; width: number }) =>
  host === "mux"
    ? `https://image.mux.com/${id}/thumbnail.jpg?time=${at.toFixed(1)}&width=${width}`
    : null;

async function openStills(
  video: Video,
  { keep, language, most }: { keep: Keep; language: string; most: number },
): Promise<Still[]> {
  const said = await readStreamCaptions(`https://stream.mux.com/${video.id}.m3u8`, language);

  const seen = await mapInTurn(said, async (one) => {
    const address = toStillAddress(video, { at: one.start + INTO_WORDS, width: GLANCE_WIDTH });

    const picture = address && (await readPicture(address));
    const glance = picture && (await readGlance(picture));
    return glance ? [{ glance, said: one }] : [];
  });

  const stills = await mapInTurn(
    keepChanges(seen.flat()).slice(0, most),
    async ({ at, ...moment }) => {
      const address = toStillAddress(video, { at, width: STILL_WIDTH });
      const picture = address && (await readPicture(address));
      const pictureId = picture && (await keep(picture));

      return pictureId
        ? [{ ...toWholeSentences(moment, said), pictureId, words: moment.words }]
        : [];
    },
  );

  return stills.flat();
}

const POSTERS: Readonly<Record<Exclude<Video["host"], "mux">, string>> = {
  loom: "https://www.loom.com/v1/oembed",
  vimeo: "https://vimeo.com/api/oembed.json",
  wistia: "https://fast.wistia.com/oembed",
  youtube: "https://www.youtube.com/oembed",
};

const PAGES: Readonly<Record<Exclude<Video["host"], "mux">, string>> = {
  loom: "https://www.loom.com/share/",
  vimeo: "https://vimeo.com/",
  wistia: "https://home.wistia.com/medias/",
  youtube: "https://www.youtube.com/watch?v=",
};

const posterSchema = z.object({ thumbnail_url: z.url({ protocol: /^https$/u }) });

/** What a host shows before one plays, as its own page would (https://oembed.com). */
async function findPoster({ host, id, key }: Video): Promise<string | null> {
  if (host === "mux") {
    return toStillAddress({ end: null, host, id, key, start: null }, { at: 0, width: STILL_WIDTH });
  }

  const url = new URL(POSTERS[host]);
  url.searchParams.set("format", "json");
  url.searchParams.set("url", [`${PAGES[host]}${id}`, key].filter(Boolean).join("/"));
  url.searchParams.set("maxwidth", String(STILL_WIDTH));

  const text = await readText(url.href);
  // oxlint-disable-next-line zoonk/no-silent-catch -- A video nobody may see anywhere else has no poster, and isn't shown.
  const { data } = await safeAsync(async () => posterSchema.parse(JSON.parse(text ?? "")));
  return data?.thumbnail_url ?? null;
}

export type OpenedVideo = {
  /** What stands for all of it, until it's played. */
  posterId: string;
  /** Its moments, in order. None for a host that says nothing of what's in it. */
  stills: Still[];
  url: string;
};

/** A page's own video, with what's said and seen in it where its host tells. Null for one that doesn't open. */
export async function openPageVideo({
  address,
  keep,
  language,
  most,
}: {
  address: string;
  keep: Keep;
  language: string;
  /** How many pictures it may add to the lesson's. */
  most: number;
}): Promise<OpenedVideo | null> {
  const video = readVideoAddress(address);

  if (!video || most < 1) {
    return null;
  }

  const stills = video.host === "mux" ? await openStills(video, { keep, language, most }) : [];
  const [first] = stills;
  const poster = first ? null : await findPoster(video);
  const picture = poster && (await readPicture(poster));
  const posterId = first?.pictureId ?? (picture && (await keep(picture)));

  return posterId
    ? { posterId, stills, url: toPlayerAddress({ ...video, end: null, start: null }) }
    : null;
}
