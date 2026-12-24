const MAX_BYTES = 500_000;

/** What changes nothing in the drawing, and could split a word the check looks for. */
const NOTES = /<!--[\s\S]*?-->|<!doctype[^>[]*>|<\?xml\s[^>]*\?>/giu;

/**
 * Shapes, their groups and their colors. Left out: what can load a file or another drawing, repeat
 * one endlessly or stack filters, which holds the renderer for minutes with no way to stop it, and
 * text, whose font we don't have.
 */
const OTHER_ELEMENT =
  /<(?!\/?(?:circle|clippath|defs|desc|ellipse|g|line|lineargradient|mask|path|polygon|polyline|radialgradient|rect|stop|style|svg|title)[\s/>])/iu;

/** The same in a style, or an escape that could spell it. */
const OTHER_STYLE = /filter|@import|&#|\\/iu;

/** A plain SVG as the text that was checked, so the renderer never reads anything else. */
export function readPlainSvg(file: Uint8Array): Buffer {
  const text = new TextDecoder().decode(file).replaceAll(NOTES, "");

  if (file.length > MAX_BYTES || OTHER_ELEMENT.test(text) || OTHER_STYLE.test(text)) {
    throw new Error("An SVG with more than plain shapes");
  }

  return Buffer.from(text);
}
