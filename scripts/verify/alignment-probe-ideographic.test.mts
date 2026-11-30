// @vitest-environment jsdom
import assert from "node:assert/strict";
import { test } from "vitest";
import { read, setUpProbeDom } from "./alignment-probe-dom.mts";
import { evaluateCapture } from "./alignment.mts";

setUpProbeDom((text) => {
  if (text === "国" || text === "국") {
    return { actualBoundingBoxAscent: 11.4, actualBoundingBoxDescent: 2.5 };
  }

  return {
    actualBoundingBoxAscent: /[\p{Script=Han}\p{Script=Hangul}]/u.test(text) ? 12.5 : 10,
    actualBoundingBoxDescent: 2.5,
  };
});

test.each(["이루고 싶은 목표 알려 주기", "達成したいことを伝える"])(
  "sets a number on the ideographic face of %s and detects a real offset",
  (label) => {
    document.body.innerHTML = `<ol data-slot="list-group" data-box="0,0,300,30">
      <li data-box="0,0,300,30">
        <span data-slot="list-row-lead" style="font-family: ui-monospace" data-box="0,5,12,20">1.</span>
        <span data-slot="list-row-title" style="font-family: system-ui" data-box="12,5,230,20">${label}</span>
      </li></ol>`;

    const capture = read();

    assert.equal(
      capture.elements.find((part) => part.part === "label")?.textBox,
      "ideographic face",
    );

    assert.deepEqual(
      evaluateCapture(capture).filter((finding) => finding.rule === "line"),
      [],
    );

    document.body.innerHTML = document.body.innerHTML.replace("0,5,12,20", "0,6,12,20");

    assert.equal(evaluateCapture(read()).find((finding) => finding.rule === "line")?.measured, 1);
  },
);
