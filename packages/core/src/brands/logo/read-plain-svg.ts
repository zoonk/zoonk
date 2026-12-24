const MAX_BYTES = 100_000;
/** It can name another encoding than the one we read. */
const DECLARATION = /^\s*<\?xml\s[^>]*>/iu;

/**
 * Anything but shapes, gradients and plain styles. The rest can load a file or hold the renderer for
 * minutes with no way to stop it (repeats, filters, clips, dashes), or needs a font we don't have.
 */
const MORE_THAN_SHAPES =
  /<(?!!--|!doctype\s|\/?(?:circle|defs|desc|ellipse|g|line|lineargradient|path|polygon|polyline|radialgradient|rect|stop|style|svg|title)[\s/>])|<style\b[^<]*<(?!\/style)|&(?!(?:amp|apos|gt|lt|quot);)|filter|dasharray|@import|\\/iu;

/** A plain SVG as the text that was checked, so the renderer never reads anything else. */
export function readPlainSvg(file: Uint8Array): Buffer {
  const text =
    file.length > MAX_BYTES ? null : new TextDecoder().decode(file).replace(DECLARATION, "");

  if (!text || !/^\s*</u.test(text) || MORE_THAN_SHAPES.test(text)) {
    throw new Error("An SVG with more than plain shapes");
  }

  return Buffer.from(text);
}
