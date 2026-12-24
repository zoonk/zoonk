import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fillPromptLanguages } from "./prompt-language";
import { selectPromptVariants } from "./prompt-variants";

describe(selectPromptVariants, () => {
  it("keeps a block on its own lines for its variant and drops it, lines included, otherwise", () => {
    const template = "# Rules\n\n{{#exam}}\nExam rule.\n\n{{/exam}}\nShared rule.\n";

    expect(selectPromptVariants({ template, variants: { exam: true } })).toBe(
      "# Rules\n\nExam rule.\n\nShared rule.\n",
    );

    expect(selectPromptVariants({ template, variants: { exam: false } })).toBe(
      "# Rules\n\nShared rule.\n",
    );
  });

  it("keeps or drops a block inside a sentence", () => {
    const template = "Verify{{#exam}}, for the part asked,{{/exam}} that keys exist.";

    expect(selectPromptVariants({ template, variants: { exam: true } })).toBe(
      "Verify, for the part asked, that keys exist.",
    );

    expect(selectPromptVariants({ template, variants: { exam: false } })).toBe(
      "Verify that keys exist.",
    );
  });

  it("reads a block inside another only when the outer one is kept", () => {
    const template = "A{{#exam}} B{{#budget}} C{{/budget}} D{{/exam}} E";

    expect(selectPromptVariants({ template, variants: { budget: true, exam: true } })).toBe(
      "A B C D E",
    );

    expect(selectPromptVariants({ template, variants: { budget: false, exam: true } })).toBe(
      "A B D E",
    );

    expect(selectPromptVariants({ template, variants: { budget: true, exam: false } })).toBe("A E");
  });

  it("keeps an inverted block only when its variant is off", () => {
    const template =
      "# Rules\n\n{{#practitioner}}\nFor practitioners.\n{{/practitioner}}\n{{^practitioner}}\nFor everyone.\n{{/practitioner}}\nShared.\n";

    expect(selectPromptVariants({ template, variants: { practitioner: true } })).toBe(
      "# Rules\n\nFor practitioners.\nShared.\n",
    );

    expect(selectPromptVariants({ template, variants: { practitioner: false } })).toBe(
      "# Rules\n\nFor everyone.\nShared.\n",
    );
  });

  it("rejects an inverted block for a variant the call doesn't know", () => {
    expect(() =>
      selectPromptVariants({ template: "{{^exm}}Rule.{{/exm}}", variants: { exam: true } }),
    ).toThrow("exm");
  });

  it("rejects a block for a variant the call doesn't know", () => {
    expect(() =>
      selectPromptVariants({ template: "{{#exm}}Exam rule.{{/exm}}", variants: { exam: true } }),
    ).toThrow("exm");
  });

  it("renders each prompt template's variant blocks and fills its language placeholders", () => {
    const tasks = join(import.meta.dirname, "..");
    const paths = globSync("**/*.prompt.md", { cwd: tasks });
    const tag = /\{\{(?<directive>[#^/])(?<name>\w+)\}\}/gu;

    for (const path of paths) {
      const stack: [string, boolean][] = [];
      const blocks: { marker: string; conditions: [string, boolean][] }[] = [];
      const source = readFileSync(join(tasks, path), "utf8");

      const template = source.replaceAll(tag, (token, directive: string, name: string) => {
        if (directive === "/") {
          if (stack.pop()?.[0] !== name) {
            throw new Error(`Unmatched variant ${name} in ${path}`);
          }

          return token;
        }

        stack.push([name, directive === "#"]);
        const marker = `\0${blocks.length}\0`;
        blocks.push({ conditions: [...stack], marker });
        return token + marker;
      });

      const defaults = Object.fromEntries(blocks.flatMap(({ conditions }) => conditions));

      const selections = [
        defaults,
        ...blocks.flatMap(({ conditions }) => [
          { ...defaults, ...Object.fromEntries(conditions) },
          {
            ...defaults,
            ...Object.fromEntries(conditions.map(([name, enabled]) => [name, !enabled])),
          },
        ]),
      ];

      for (const variants of selections) {
        const text = selectPromptVariants({ template, variants });

        const rendered = fillPromptLanguages({
          learnerLanguage: "pt",
          targetLanguage: "en",
          template: text,
        });

        expect({
          path,
          unfilled: /\{\{(?:[#^/]\w+|(?:LEARNER|TARGET)_LANGUAGE)\}\}/u.exec(rendered),
        }).toStrictEqual({ path, unfilled: null });

        // One pass: looking for each marker by itself took longer than all the rest of this test.
        const kept = new Set(rendered.match(/\0\d+\0/gu));

        expect(blocks.filter(({ marker }) => kept.has(marker))).toStrictEqual(
          blocks.filter(({ conditions }) =>
            conditions.every(([name, enabled]) => variants[name] === enabled),
          ),
        );
      }
    }
  });
});
