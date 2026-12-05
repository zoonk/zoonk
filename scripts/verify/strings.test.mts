import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { readCatalog } from "./strings.mts";

const WEB = "apps/main/messages/en.po";
const SOURCE = "apps/main/src/start.tsx";

function po(entries: string[][]): string {
  return ['msgid ""', 'msgstr ""', "", ...entries.flatMap((entry) => [...entry, ""])].join("\n");
}

describe("reading the catalogs", () => {
  it("reads a web catalog's strings, notes and the sources that use them", () => {
    const catalog = po([
      ["#. “Daily time” is how long the learner studies.", "#: src/start.tsx", 'msgid "Save"'],
      ['msgid ""', String.raw`"Two \"quoted\" "`, '"lines"'],
    ]);

    assert.deepEqual(readCatalog(WEB, catalog), [
      {
        line: 6,
        note: "“Daily time” is how long the learner studies.",
        sources: [SOURCE],
        text: "Save",
      },
      { line: 8, note: "", sources: [], text: 'Two "quoted" lines' },
    ]);
  });

  it("reads Apple's English values and Android's translatable strings", () => {
    const apple = JSON.stringify(
      {
        sourceLanguage: "en",
        strings: {
          "%lld lessons": {
            localizations: {
              en: { variations: { plural: { one: { stringUnit: { value: "%lld lesson" } } } } },
            },
          },
          'Keep "this" : plan': { comment: "Keeps the plan", localizations: { pt: {} } },
        },
      },
      null,
      2,
    ).replaceAll('":', '" :');

    assert.deepEqual(
      readCatalog("apps/apple/Zoonk/Resources/Localization/Plan.xcstrings", apple).map(
        ({ line, note, text }) => `${line} ${text} (${note})`,
      ),
      ["4 %lld lesson ()", '19 Keep "this" : plan (Keeps the plan)'],
    );

    const android = [
      "<resources>",
      '    <string name="app_name" translatable="false">Zoonk</string>',
      "    <!-- A button. -->",
      String.raw`    <string name="keep">Keep what you\'ve done</string>`,
      "</resources>",
    ].join("\n");

    assert.deepEqual(
      readCatalog("apps/android/core/resources/src/main/res/values/strings_plan.xml", android),
      [{ line: 4, note: "A button.", sources: [], text: "Keep what you've done" }],
    );
  });
});
