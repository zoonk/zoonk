import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { optimizeImage } from "@zoonk/core/images/optimize-image";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";

const ROOT_OPEN_GRAPH_IMAGE_PATH = "src/app/icon.svg";

/** The only course art a card reads from `public`: a subject's default chapter picture. */
const CHAPTER_ART_PATH = "/catalog/chapters/";

type CatalogImageSource =
  | { kind: "chapter"; file: string }
  | { kind: "remote"; url: string }
  | { kind: "root" };

function isImageSource(source: CatalogImageSource | null): source is CatalogImageSource {
  return Boolean(source);
}

/**
 * Typed sources avoid dynamic filesystem joins, which make the build trace too much: a local file is
 * read only from the chapter art's own folder, so the rest of `public` stays out of the function.
 */
function getImageSource(source: string | null | undefined): CatalogImageSource | null {
  if (!source) {
    return null;
  }

  if (source.startsWith("https://") || source.startsWith("http://")) {
    return { kind: "remote", url: source };
  }

  if (source.startsWith(CHAPTER_ART_PATH)) {
    return { file: source.slice(CHAPTER_ART_PATH.length), kind: "chapter" };
  }

  return null;
}

export async function getRenderableImageSrc({
  fallbackImagePath,
  imageUrl,
}: {
  fallbackImagePath: string;
  imageUrl?: string | null;
}): Promise<string> {
  const sources = [
    getImageSource(imageUrl),
    getImageSource(fallbackImagePath),
    { kind: "root" } as const,
  ].filter((source) => isImageSource(source));

  return getFirstRenderableImageSrc(sources);
}

async function getFirstRenderableImageSrc(sources: CatalogImageSource[]): Promise<string> {
  const [source, ...remainingSources] = sources;

  if (!source) {
    return "";
  }

  const image = await readImageBytes(source);
  const dataUrl = image ? await getPngDataUrl({ image }) : null;

  if (dataUrl) {
    return dataUrl;
  }

  return getFirstRenderableImageSrc(remainingSources);
}

/** `next/og` renders PNG data URLs reliably, but the catalog art is stored as WebP. */
export async function getPngDataUrl({ image }: { image: Buffer }): Promise<string | null> {
  const { data, error } = await optimizeImage({ format: "png", image, quality: 92 });

  if (error) {
    logWarning("Share card image couldn't be converted; drawing the next source instead:", error);
    return null;
  }

  return `data:image/png;base64,${data.toString("base64")}`;
}

async function readImageBytes(source: CatalogImageSource): Promise<Buffer | null> {
  if (source.kind === "remote") {
    return fetchRemoteImage(source.url);
  }

  if (source.kind === "chapter") {
    return readLocalImage(join(process.cwd(), "public/catalog/chapters", source.file));
  }

  return readLocalImage(join(process.cwd(), ROOT_OPEN_GRAPH_IMAGE_PATH));
}

async function fetchRemoteImage(url: string): Promise<Buffer | null> {
  const { data, error } = await safeAsync(async () => {
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Image request failed with ${response.status}`);
    }

    return Buffer.from(await response.arrayBuffer());
  });

  if (error) {
    logWarning("Share card image unavailable; drawing the next source instead:", error);
  }

  return data;
}

async function readLocalImage(path: string): Promise<Buffer | null> {
  const { data, error } = await safeAsync(() => readFile(path));

  if (error) {
    logWarning("Share card image unavailable; drawing the next source instead:", error);
  }

  return data;
}
