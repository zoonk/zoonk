import { type Finding } from "./checks.mts";
import { lead, px } from "./craft-rules.mts";
import { type Content, type LinePage, type OutlinedBox, type Rule } from "./lines-probe.mts";

/**
 * D2's numbers. A rule this near a box's edge, or another rule, with nothing drawn between them
 * reads as a second edge on the same place. Rules hug a field when the one over it is no farther
 * than a label and a prompt and the field is most of their width; a box shorter than `chip` is a
 * chip or a keycap, never what rules are around.
 */
export const LINE_LIMITS = { chip: 40, label: 128, near: 16, overlap: 0.5, stacked: 8, wide: 0.6 };

type Span = { left: number; right: number };

function overlap(one: Span, other: Span) {
  const shared = Math.min(one.right, other.right) - Math.max(one.left, other.left);
  const shorter = Math.min(one.right - one.left, other.right - other.left);
  return shorter > 0 ? shared / shorter : 0;
}

/** Content drawn between two heights, under the rule's span. */
function between(content: Content[], span: Span, above: number, below: number) {
  return content.filter(
    (item) =>
      item.bottom > above + 1 &&
      item.top < below - 1 &&
      overlap(item, span) > 0 &&
      item.right > item.left,
  );
}

function inside(inner: OutlinedBox, outer: OutlinedBox) {
  return (
    inner !== outer &&
    inner.left >= outer.left &&
    inner.right <= outer.right &&
    inner.top >= outer.top &&
    inner.bottom <= outer.bottom
  );
}

/** Each rule paired with the next one under it across the same span: the band they bracket. */
function bands(rules: Rule[]) {
  const sorted = rules.toSorted((one, other) => one.top - other.top);

  return sorted.flatMap((upper, index) => {
    const lower = sorted
      .slice(index + 1)
      .find((rule) => rule.top > upper.top && overlap(rule, upper) >= LINE_LIMITS.overlap);

    return lower ? [{ lower, upper }] : [];
  });
}

/**
 * Two rules around one field, with at most its label and prompt above it and nothing under it: the
 * field's outline already sets it apart. A panel between rules (a plate, a card's section) is left
 * to the reader.
 */
function aroundOneBox(page: LinePage): { finding: Finding; rules: Rule[] }[] {
  return bands(page.rules).flatMap(({ lower, upper }) => {
    const held = page.boxes.filter(
      (box) =>
        box.control &&
        box.top >= upper.top &&
        box.bottom <= lower.top &&
        overlap(box, upper) > 0 &&
        box.bottom - box.top >= LINE_LIMITS.chip,
    );

    const outermost = held.filter((box) => !held.some((other) => inside(box, other)));
    const [only] = outermost;
    const width = upper.right - upper.left;

    if (outermost.length !== 1 || !only || only.right - only.left < width * LINE_LIMITS.wide) {
      return [];
    }

    const hugged =
      only.top - upper.top <= LINE_LIMITS.label && lower.top - only.bottom <= LINE_LIMITS.near;

    if (!hugged || between(page.content, upper, only.bottom, lower.top).length > 0) {
      return [];
    }

    return [
      {
        finding: lead(
          "D2",
          `${only.label}: a field with a rule above and below it, though its own outline already sets it apart. Remove both rules; space groups it with its label`,
        ),
        rules: [upper, lower],
      },
    ];
  });
}

/**
 * A rule a few pixels from the top or bottom edge of a box as wide as it, nothing between: the same
 * edge twice. A control in a list's row is narrower than the row's rules and isn't counted.
 */
function againstAnEdge(page: LinePage, skip: Set<Rule>): Finding[] {
  return page.rules
    .filter((rule) => !skip.has(rule))
    .flatMap((rule) => {
      const near = page.boxes.flatMap((box) => {
        const spans = box.right - box.left >= (rule.right - rule.left) * LINE_LIMITS.wide;

        if (!spans || overlap(rule, box) < LINE_LIMITS.overlap) {
          return [];
        }

        const under = rule.top - box.bottom;
        const over = box.top - rule.top;
        const gap = under >= 0 ? under : over;
        const [above, below] = under >= 0 ? [box.bottom, rule.top] : [rule.top, box.top];

        return gap >= 0 &&
          gap <= LINE_LIMITS.near &&
          between(page.content, rule, above, below).length === 0
          ? [{ box, gap }]
          : [];
      });

      const closest = near.toSorted((one, other) => one.gap - other.gap)[0];

      return closest
        ? [
            lead(
              "D2",
              `${rule.label}: a rule ${px(closest.gap)} from the edge of ${closest.box.label} with nothing between. The edge already ends it: remove the rule`,
              closest.gap,
            ),
          ]
        : [];
    });
}

/** Two rules a few pixels apart with nothing between: one line drawn twice. */
function stacked(page: LinePage): Finding[] {
  return bands(page.rules).flatMap(({ lower, upper }) => {
    const gap = lower.top - upper.top;

    return gap <= LINE_LIMITS.stacked &&
      between(page.content, upper, upper.top, lower.top).length === 0
      ? [
          lead(
            "D2",
            `${upper.label} and ${lower.label}: two rules ${px(gap)} apart, nothing between. Keep one`,
            gap,
          ),
        ]
      : [];
  });
}

/** D2: lines that separate nothing space doesn't already, each with its fix. One lead per message. */
export function lineFindings(page: LinePage): Finding[] {
  const around = aroundOneBox(page);
  const counted = new Set(around.flatMap((item) => item.rules));

  const findings = [
    ...around.map((item) => item.finding),
    ...againstAnEdge(page, counted),
    ...stacked(page),
  ];

  return [...new Map(findings.map((finding) => [finding.message, finding])).values()];
}
