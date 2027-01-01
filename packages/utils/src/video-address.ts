/** Where companies keep the videos their pages play. Each has a player that opens at a moment. */
type VideoHost = "loom" | "mux" | "vimeo" | "wistia" | "youtube";

export type Video = {
  /** In seconds from its start. Null plays on to the end. */
  end: number | null;
  host: VideoHost;
  id: string;
  /** What opens one that isn't listed. */
  key: string | null;
  start: number | null;
};

type Found = Pick<Video, "id"> & Partial<Pick<Video, "end" | "key" | "start">>;

const SECONDS = /^(?:(?<hours>\d+)h)?(?:(?<minutes>\d+)m)?(?:(?<seconds>\d+)(?:\.\d+)?s?)?$/iu;
const IN_HOUR = 3600;
const IN_MINUTE = 60;

/** `90`, `90s` and `1m30s` are the same moment. */
function readSeconds(written: string | null | undefined): number | null {
  const { hours, minutes, seconds } = SECONDS.exec(written ?? "")?.groups ?? {};

  const total =
    Number(hours ?? 0) * IN_HOUR + Number(minutes ?? 0) * IN_MINUTE + Number(seconds ?? 0);

  return total > 0 ? total : null;
}

const YOUTUBE_HOSTS: ReadonlySet<string> = new Set([
  "i.ytimg.com",
  "img.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "youtube.com",
]);

function readYouTube({ hostname, pathname, searchParams }: URL): Found | null {
  const host = hostname.replace(/^(?:m|www)\./u, "");
  const named = /^\/(?:embed|live|shorts|v|vi|vi_webp)\/(?<id>[^/]+)/u.exec(pathname)?.groups?.id;
  const watched = pathname === "/watch" ? searchParams.get("v") : null;
  const id = host === "youtu.be" ? pathname.slice(1) : (named ?? watched);

  return (host === "youtu.be" || YOUTUBE_HOSTS.has(host)) && id && /^[\w-]{11}$/u.test(id)
    ? {
        end: readSeconds(searchParams.get("end")),
        id,
        start: readSeconds(searchParams.get("start") ?? searchParams.get("t")),
      }
    : null;
}

function readVimeo({ hash, hostname, pathname, searchParams }: URL): Found | null {
  const path =
    hostname === "player.vimeo.com"
      ? /^\/video\/(?<id>\d+)$/u
      : /^\/(?<id>\d+)(?:\/(?<key>[a-f\d]+))?$/u;

  const { id, key } = path.exec(pathname)?.groups ?? {};
  const asked = searchParams.get("h") ?? "";

  return /^(?:(?:player|www)\.)?vimeo\.com$/u.test(hostname) && id
    ? {
        id,
        key: key ?? (/^[a-f\d]+$/u.test(asked) ? asked : null),
        start: readSeconds(new URLSearchParams(hash.slice(1)).get("t")),
      }
    : null;
}

function readLoom({ hostname, pathname, searchParams }: URL): Found | null {
  const id = /^\/(?:embed|share)\/(?<id>[a-f\d]{32})$/u.exec(pathname)?.groups?.id;

  return /^(?:www\.)?loom\.com$/u.test(hostname) && id
    ? { id, start: readSeconds(searchParams.get("t")) }
    : null;
}

function readWistia({ hostname, pathname, searchParams }: URL): Found | null {
  const id = /^\/(?:embed\/(?:iframe|medias)|medias)\/(?<id>[a-z\d]{10})(?:\.jsonp?)?$/u.exec(
    pathname,
  )?.groups?.id;

  return /(?:^|\.)wistia\.(?:com|net)$/u.test(hostname) && id
    ? { id, start: readSeconds(searchParams.get("time")) }
    : null;
}

function readMux({ hostname, pathname, searchParams }: URL): Found | null {
  const id = /^\/(?:watch\/)?(?<id>[A-Za-z\d]{20,80})(?:\.m3u8)?(?:\/|$)/u.exec(pathname)?.groups
    ?.id;

  return /^(?:image|player|stream)\.mux\.com$/u.test(hostname) && id
    ? {
        end: readSeconds(searchParams.get("asset-end-time")),
        id,
        start: readSeconds(searchParams.get("asset-start-time") ?? searchParams.get("start-time")),
      }
    : null;
}

const READERS: Readonly<Record<VideoHost, (url: URL) => Found | null>> = {
  loom: readLoom,
  mux: readMux,
  vimeo: readVimeo,
  wistia: readWistia,
  youtube: readYouTube,
};

/** A video by any address it goes by: its page, its player, a file or a picture of it. Null for anything else. */
export function readVideoAddress(address: string): Video | null {
  const url = URL.canParse(address) ? new URL(address) : null;

  if (url?.protocol !== "https:") {
    return null;
  }

  for (const host of ["youtube", "vimeo", "loom", "wistia", "mux"] as const) {
    const found = READERS[host](url);

    if (found) {
      return { end: null, host, key: null, start: null, ...found };
    }
  }

  return null;
}

function toAddress(base: string, params: Readonly<Record<string, number | string | null>>): string {
  const url = new URL(base);

  for (const [name, value] of Object.entries(params)) {
    if (value !== null) {
      url.searchParams.set(name, String(value));
    }
  }

  return url.href;
}

/** Whether its player stops where a part of it ends. The others play on. */
export const canEnd = ({ host }: Pick<Video, "host">): boolean =>
  host === "mux" || host === "youtube";

/** Its player's page, which plays as it opens. */
export function toPlayerAddress({ end, host, id, key, start }: Video): string {
  switch (host) {
    case "loom":
      return toAddress(`https://www.loom.com/embed/${id}`, { autoplay: 1, t: start });
    case "mux":
      return toAddress(
        `https://player.mux.com/${id}`,
        end === null
          ? { autoplay: "true", "start-time": start }
          : { "asset-end-time": end, "asset-start-time": start ?? 0, autoplay: "true" },
      );
    case "vimeo":
      return [
        toAddress(`https://player.vimeo.com/video/${id}`, {
          autoplay: 1,
          dnt: 1,
          // oxlint-disable-next-line id-length -- What Vimeo calls it.
          h: key,
        }),
        ...(start === null ? [] : [`#t=${start}s`]),
      ].join("");
    case "wistia":
      return toAddress(`https://fast.wistia.net/embed/iframe/${id}`, {
        autoPlay: "true",
        time: start,
      });
    case "youtube":
      return toAddress(`https://www.youtube-nocookie.com/embed/${id}`, {
        autoplay: 1,
        end,
        rel: 0,
        start,
      });
    default:
      return host satisfies never;
  }
}
