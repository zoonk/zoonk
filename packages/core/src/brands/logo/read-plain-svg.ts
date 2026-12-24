const MAX_BYTES = 100_000;
/** It can name another encoding than the one we read. */
const DECLARATION = /^\s*<\?xml\s[^>]*>/iu;

/**
 * Anything but shapes, gradients and plain styles. The rest can load a file or hold the renderer for
 * minutes with no way to stop it (repeats, filters, clips, dashes), or needs a font we don't have.
 */
const MORE_THAN_SHAPES =
  /<(?!!--|!doctype\s|\/?(?:circle|defs|desc|ellipse|g|line|lineargradient|path|polygon|polyline|radialgradient|rect|stop|style|svg|title)[\s/>])|<style\b[^<]*<(?!\/style)|&(?!(?:amp|apos|gt|lt|quot);)|filter|dasharray|@import|\\/iu;

const FIRST_BYTES = 100;
const GZIP = 31;

/** Told by how it starts, so nothing parses or unpacks one before it's checked. */
export function isSvg(file: Uint8Array): boolean {
  return file[0] === GZIP || /^\s*</u.test(new TextDecoder().decode(file.subarray(0, FIRST_BYTES)));
}

/** A plain SVG as the text that was checked, so the renderer never reads anything else. */
export function readPlainSvg(file: Uint8Array): Buffer {
  const text =
    file.length > MAX_BYTES ? null : new TextDecoder().decode(file).replace(DECLARATION, "");

  if (text === null || MORE_THAN_SHAPES.test(text)) {
    throw new Error("An SVG with more than plain shapes");
  }

  return Buffer.from(text);
}
