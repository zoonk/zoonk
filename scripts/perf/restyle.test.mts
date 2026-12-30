import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { restyleProblems } from "./restyle.mts";

function countProblems(css: string) {
  return restyleProblems([{ css, where: "app.css" }]).length;
}

/** Each expectation is what Chromium 161 restyles when an element is added to a page of a thousand. */
describe(restyleProblems, () => {
  it.each([
    ".bar:has(> i) > * { color: red }",
    ".bar:not(:has(i)) [data-slot=end] { color: red }",
    ".bar:has(i) [data-slot=end][data-highlighted] { color: red }",
    ".bar:has(i) .row > :hover { color: red }",
    ".bar:has(i) .row ~ * { color: red }",
    ".bar:has(i) svg { color: red }",
    ".bar:last-child > * { color: red }",
    ".bar > .end:only-child > * { color: red }",
    ".wide:where(:has(i) *) { color: red }",
    ".row[data-slot=end]:is(.bar:has(i) > *) { color: red }",
    ".bar:has(i) > * { @media (width >= 1px) { color: red } }",
    ".bar:has(i) [data-slot=end]:is(.end, .row) { color: red }",
    ".bar:has(i) { & > * { color: red } }",
    ".end { :has(i) :is(&, *) { color: red } }",
    "[data-slot=bar] { .top:has(i) & { color: red } }",
    String.raw`.has-\[i\]\:\*\:hidden:has(i) > * { color: red }`,
  ])("refuses %s", (css) => {
    assert.equal(countProblems(css), 1);
  });

  it.each([
    ".bar:has(> [data-slot=end] *) { color: red }",
    ".bar > :has(i) { color: red }",
    ".bar > :last-child { color: red }",
    ".bar:last-child > .end { color: red }",
    ".bar:first-child > * { color: red }",
    ".bar:has(i) ~ * { color: red }",
    ".bar:has(i) > .end:not(:empty) { color: red }",
    ".bar:has(i) .end[data-slot=end]::before { color: red }",
    ".bar:has(i) :is(.end, .row[data-active]) { color: red }",
    ".bar:has(i) [aria-current=page] { color: red }",
    ".bar:has(i) :focus-visible { color: red }",
    ":where(:has(i)) .wide { color: red }",
    String.raw`:is(:where(.group\/bar):has(i) .group-has-\[i\]\/bar\:hidden) { color: red }`,
    ".end { .bar:has(i) & { color: red } }",
    "@media print { .bar:has(i) > * { color: red } }",
  ])("accepts %s", (css) => {
    assert.equal(countProblems(css), 0);
  });
});
