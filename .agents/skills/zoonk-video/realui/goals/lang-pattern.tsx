// The rule several mistakes share, as practicing them opens (/mistakes/practice), from story.language.pattern.
import { DrillIdeas } from "@repo/packages/learn/src/mistakes/drill/drill-intro.tsx";
import { story, type Lang } from "../story";
import { LangLearn } from "./lang-frame";

export function Pattern({ lang }: { lang: Lang }) {
  const { rows, rule, title } = story[lang].language.pattern;

  return (
    <LangLearn>
      <main className="mx-auto flex w-full max-w-xl flex-col px-4 py-6">
        <DrillIdeas
          count={0}
          drill={{
            kind: "reteach",
            lesson: {
              id: "lesson",
              ideas: [rule],
              rule: {
                contrast: rows.map(([head, meaning, example]) => ({
                  example,
                  label: `${head} ${meaning}`,
                })),
                id: "rule",
              },
              title,
            },
          }}
        />
      </main>
    </LangLearn>
  );
}
