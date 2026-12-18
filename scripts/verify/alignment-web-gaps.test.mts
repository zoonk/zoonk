import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "vitest";
import { type Capture } from "./alignment-capture.mts";
import { webGapLeads } from "./alignment-web-gaps.mts";

/** Real captures, trimmed to their texts: the native screens before the owner's report and after. */
const CASES = JSON.parse(
  readFileSync(join(import.meta.dirname, "alignment-web-gaps-cases.json"), "utf8"),
) as Record<string, Capture>;

function real(name: string): Capture {
  const capture = CASES[name];
  assert.ok(capture, name);
  return capture;
}

const web = [real("web /en/plan, phone"), real("web /en/stats, phone")];

function gaps(...natives: Capture[]) {
  return webGapLeads([...web, ...natives]).map(({ detail, measured }) => ({ detail, measured }));
}

describe("a native screen's room between its texts, against main's", () => {
  it("fails the iPhone Plan's 44 pt from its title to its readout, where main leaves 28", () => {
    assert.deepEqual(gaps(real("apple /plan before, phone")), [
      { detail: '"plan" to "": 44 pt here, 28 px on the web', measured: 16 },
    ]);
  });

  it("fails the iPhone Statistics' 47 pt from its title to Level, where main leaves 40", () => {
    assert.deepEqual(gaps(real("apple /stats before, phone")), [
      { detail: '"statistics" to "level": 47 pt here, 40 px on the web', measured: 7 },
    ]);
  });

  it("fails Android's Statistics 10 dp short, pairing a render named after its test with the one page", () => {
    const render = real("android stats overview before, phone");

    assert.deepEqual(
      webGapLeads([real("web /en/stats, phone"), render]).map(({ measured }) => measured),
      [-10],
    );
  });

  it("passes the screens once their blocks keep main's gap", () => {
    assert.deepEqual(gaps(real("apple /plan after, phone"), real("apple /stats after, phone")), []);

    assert.deepEqual(
      webGapLeads([real("web /en/stats, phone"), real("android stats overview after, phone")]),
      [],
    );
  });

  it("leads with a native screen no web capture pairs with, never passing it silently", () => {
    const render = real("android stats overview before, phone");

    assert.deepEqual(
      webGapLeads([render, ...web]).map(({ level, rule }) => ({ level, rule })),
      [{ level: "discovery", rule: "web-gaps" }],
    );

    assert.deepEqual(
      webGapLeads([real("apple /plan before, phone")]).map(({ level }) => level),
      ["discovery"],
    );
  });

  it("leads with a native screen the run's one web page shares no neighboring texts with", () => {
    assert.deepEqual(
      webGapLeads([real("web /en/plan, phone"), real("android stats overview before, phone")]).map(
        ({ level }) => level,
      ),
      ["discovery"],
    );
  });

  it("judges no capture whose run never reached its screen", () => {
    assert.deepEqual(
      webGapLeads([...web, { ...real("apple /stats before, phone"), reached: false }]),
      [],
    );
  });
});
