import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../../../..");

const players = [
  {
    bar: /<(?:QuestionActions|TaskActions|LessonStepActions|ActivityBarAction|MainActionSlot)\b/u,
    customRow: /<(?:TaskActionBar|BottomBar)\b[^>]*>\s*<(?:div|button|Button|EnterButton)\b/u,
    fix: "Use QuestionActions in TaskActionBar with the second action in secondary.",
    inline:
      /<(?:Button|button|EnterButton)\b[^>]*\bon(?:Click|Press)=\{(?:\(\) => )?(?:press|actions\.(?:check|continue|tryAgain|startPractice|skipSteps|submitSpokenAnswer)|on(?:Continue|CheckAnswer|Finish|Next|TryAgain|Defer|SkipStep))\b/u,
    platform: "web",
    scope: /^(?:export )?function /gmu,
    sources: [
      "packages/player/src/**/*.tsx",
      "packages/learn/src/{exam,mistakes,mock,questions}/**/*.tsx",
    ],
  },
  {
    bar: /\b(?:(?:TaskActions|LessonStepActions|pager\.Actions|StepPager|VoiceAnswerButton|TakeTaskBarKey|MainAction|BarSide)\s*[({]|lastActions\s*=)/u,
    customRow: /\bTaskActionBar\s*\{\s*(?:Row|Column|Button|OutlinedButton)\b/u,
    fix: "Use TaskActions in TaskActionBar and pass its main modifier to the primary button.",
    inline:
      /\bonClick\s*=\s*(?:\{\s*)?(?:press|model\.check|actions::(?:runPrimary|check|replay)|dispatch\(LessonAction\.(?:Continue|TryAgain|SkipSteps)|on(?:Continue|CheckAnswer|Finish|Next|TryAgain|Defer|SkipStep))\b/u,
    platform: "Android",
    scope: /^(?:(?:private|internal|public) )?fun /gmu,
    sources: [
      "apps/android/core/question/src/main/**/feature/audio/VoiceAnswer.kt",
      "apps/android/feature/{player,practice,exam}/src/main/**/*.kt",
      "apps/android/core/*/src/main/**/feature/{activities,player,practice,questions,exam,mock,placementtest,mistakes}/**/*.kt",
    ],
  },
  {
    bar: /\.(?:bottomBar|practiceMainAction|barMainAction)\b/u,
    customRow: /\.bottomBar\s*\{\s*HStack\b/u,
    fix: "Put actions directly in .bottomBar, with .barMainAction() on the main button.",
    inline:
      /\b(?:Busy)?Button\s*(?:\((?:isBusy: [^,]+, )?action:\s*|\{\s*)(?:press(?!\()|(?:\w+ = )?Task \{ await check\(|store\.(?:continueLesson|check|tryAgain|repeatPractice)|on(?:Continue|CheckAnswer|Finish|Next|TryAgain|Defer|SkipStep))\b/u,
    platform: "iPhone",
    scope: /^(?:(?:private|internal) )?struct /gmu,
    sources: [
      "apps/apple/{Zoonk,ZoonkShared}/Features/Voice/Audio/VoiceAnswerRecorder.swift",
      "apps/apple/{Zoonk,ZoonkShared}/Features/{Player,Activities,Practice,Mock,Exam,PlacementTest,FocusTest}/**/*.swift",
    ],
  },
];

describe("Player actions", () => {
  it.each(players)(
    "keeps player actions in the shared bar for $platform",
    ({ sources, customRow, inline, bar, fix, scope }) => {
      const files = globSync(sources, { cwd: root, exclude: ["**/*.test.tsx"] });

      expect(files.length).toBeGreaterThan(0);

      const violations = files.flatMap((file) => {
        const source = readFileSync(resolve(root, file), "utf8");
        const boundaries = [0, ...Array.from(source.matchAll(scope), (match) => match.index)];

        return boundaries.flatMap((start, index) => {
          const body = source.slice(start, boundaries[index + 1]);
          const hit = customRow.exec(body) ?? (!bar.test(body) && inline.exec(body));

          return hit
            ? [`${file}:${source.slice(0, start + hit.index).split("\n").length} ${fix}`]
            : [];
        });
      });

      expect(violations).toStrictEqual([]);
    },
  );
});

describe("Practice feedback", () => {
  it.each([
    { platform: "web", sources: ["packages/player/src/activities/**/*.tsx"] },
    {
      platform: "Android",
      sources: [
        "apps/android/core/lesson/src/main/**/activities/**/*.kt",
        "apps/android/feature/player/src/main/**/player/{Reopen*,*Practice}.kt",
      ],
    },
    {
      platform: "iPhone",
      sources: [
        "apps/apple/{Zoonk,ZoonkShared}/Features/Activities/**/*.swift",
        "apps/apple/{Zoonk,ZoonkShared}/Features/Player/Views/*Practice.swift",
      ],
    },
  ])("keeps verdicts out of $platform practice canvases", ({ sources }) => {
    const files = globSync(sources, { cwd: root });

    expect(files.length).toBeGreaterThan(0);

    expect(
      files.filter((file) =>
        /(?:<|\b)Verdict(?:Bar(?:Header|Verdict)?|Header)\s*[({> ]/u.test(
          readFileSync(resolve(root, file), "utf8"),
        ),
      ),
      "Pass the assessment to the player's shared feedback band.",
    ).toStrictEqual([]);
  });
});
