"use client";

import { type SkillTestOptions } from "@zoonk/core/skill-tests/skill-test-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type GenerationRun } from "@zoonk/learn/generation/generation-run";
import { SkillTestStart } from "@zoonk/learn/skill-test/skill-test-start";
import { type SkillTestRefusal } from "@zoonk/learn/skill-test/skill-test-start-actions";
import { type SkillTestOption } from "@zoonk/learn/skill-test/skill-test-types";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useState, useTransition } from "react";
import { useRouter } from "../i18n/navigation";
import { skillTestHref } from "../lib/skill-test/skill-test-href";
import { startSkillTestFromBrowser } from "../lib/skill-test/start-skill-test";
import { useWorkflowRun } from "../lib/workflow/use-workflow-run";

type Screen = Omit<React.ComponentProps<typeof SkillTestStart>, "run">;

/** Its questions being written. Start comes back once they are: the clock never starts by itself. */
function SkillTestWriting({
  generationId,
  onWritten,
  restart,
  ...screen
}: Screen & {
  generationId: string;
  onWritten: () => void;
  restart: () => Promise<string | null>;
}) {
  const run: GenerationRun = useWorkflowRun({
    generationId,
    kind: "skillTestQuestions",
    onReady: onWritten,
    restart,
  });

  return <SkillTestStart {...screen} run={run} />;
}

export function SkillTestStartClient({
  access,
  exitHref,
  generationId,
  moreTime,
  option,
  profileSkillId,
  rules,
}: {
  access: SkillTestOptions["access"];
  exitHref: string;
  generationId: string | null;
  moreTime: boolean;
  option: SkillTestOption;
  profileSkillId?: string;
  rules: SkillTestOptions["passRules"];
}) {
  const router = useRouter();
  const language = useAppLocale();
  const [writing, setWriting] = useState(generationId);
  const [refusal, setRefusal] = useState<SkillTestRefusal | null>(null);
  const [isPending, startTransition] = useTransition();
  const { target } = option;

  const open = async (hasMoreTime: boolean): Promise<string | null> => {
    setRefusal(null);

    const opened = await untilNavigation(
      startSkillTestFromBrowser({ language, moreTime: hasMoreTime, profileSkillId, target }),
    ).catch(() => ({ status: "failed" }) as const);

    if (opened === LEFT) {
      return null;
    }

    if (opened.status === "started") {
      router.replace(`/skill-test/${opened.id}`);
      return null;
    }

    if (opened.status === "writing") {
      setWriting(opened.generationId);

      // The address keeps the run, so a reload comes back to the same wait.
      globalThis.history.replaceState(
        globalThis.history.state,
        "",
        `${globalThis.location.pathname}?${new URL(
          skillTestHref({ generationId: opened.generationId, profileSkillId, target }),
          globalThis.location.origin,
        ).searchParams.toString()}`,
      );

      return opened.generationId;
    }

    if (opened.status === "later") {
      router.refresh();
      return null;
    }

    setRefusal(opened);
    setWriting(null);
    return null;
  };

  const screen = {
    access,
    exitHref,
    moreTime,
    onStart: (hasMoreTime: boolean) =>
      startTransition(async () => {
        await open(hasMoreTime);
      }),
    option,
    refusal,
    rules,
    starting: isPending,
  };

  return writing ? (
    <SkillTestWriting
      {...screen}
      generationId={writing}
      onWritten={() => setWriting(null)}
      restart={() => open(moreTime)}
    />
  ) : (
    <SkillTestStart {...screen} run={null} />
  );
}
