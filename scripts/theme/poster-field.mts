import { type Rgba, parseHex } from "./color.mts";
import { type Mode, parseCss, tokensAt } from "./palette.mts";

/** The public site's deep blue field, which the apps draw only on the screen that asks for an update. */
const FIELD = '[data-tone="blue"]';
const DARK = "@media (prefers-color-scheme: dark)";
const DEEP_FIELDS = '&:is([data-tone="blue"], [data-tone="violet"])';
const FIELD_ROOTS = ".st-field,\n.st-poster,\n.st-tile,\n.st-top:not([data-scrolled])";
const GRADIENT_STOPS = ["poster-start", "poster-middle", "poster-end"] as const;

function color(value: string | undefined, name: string): Rgba {
  const parsed = parseHex(value ?? "");

  if (!parsed) {
    throw new Error(`posters.css has no hex color for ${name}`);
  }

  return parsed;
}

function gradientStops(field: Map<string, string>): [string, Rgba][] {
  const stops = field.get("st-field")?.match(/#[\da-f]{6}/giu) ?? [];

  if (stops.length !== GRADIENT_STOPS.length) {
    throw new Error("posters.css's blue field isn't a gradient of three colors");
  }

  return GRADIENT_STOPS.map((name, index) => [name, color(stops[index], name)]);
}

/**
 * The field's gradient and what lies on it, by mode. With more contrast asked for, both appearances
 * take the deeper field, where its words read best. The button is the site's own on a field, as it
 * is in the dark.
 */
export function readPosterField(postersCss: string): Record<Mode, Map<string, Rgba>> {
  const root = parseCss(postersCss);
  const words = tokensAt(root, [FIELD_ROOTS, DEEP_FIELDS]);
  const paper = root.children.find((block) => block.declarations.has("st-go"));
  const button = paper && tokensAt(paper, [DARK]);

  const onField: [string, Rgba][] = [
    ["poster-text", color(words.get("st-ink"), "poster-text")],
    ["poster-accent", color(words.get("st-accent"), "poster-accent")],
    ["poster-action", color(button?.get("st-go"), "poster-action")],
    ["poster-action-text", color(button?.get("st-go-ink"), "poster-action-text")],
  ];

  const light = new Map([...gradientStops(tokensAt(root, [FIELD])), ...onField]);
  const dark = new Map([...gradientStops(tokensAt(root, [FIELD, DARK])), ...onField]);

  return { dark, darkMoreContrast: dark, light, lightMoreContrast: dark };
}
