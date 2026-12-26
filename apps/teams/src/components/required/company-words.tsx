"use client";

import { TeamsLink } from "@/components/app/teams-link";
import { useAsked } from "@/components/given/asked-words";
import { useChange } from "@/components/use-change";
import { sayWordsReadAction } from "@/lib/actions/finish-actions";
import { getGivenPath } from "@/lib/learn-paths";
import { type seeCompanyWords } from "@zoonk/core/teams/required/finish-mine";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { TaskActionLabel } from "@zoonk/learn/_components/task-layout";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { CompanyWordsList } from "./from-company";
import { WrittenIn, useWrittenIn } from "./written-in";

/** A part of the course like its lessons, and it's in the proof that they saw it. */
export function CompanyWords({
  after,
  company,
  hash,
  words: { isRead, own, part, title },
  workId,
}: {
  /** Where they go on once they read it. */
  after: string;
  company: string;
  hash: string;
  words: z.output<typeof seeCompanyWords.output>;
  workId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { companyWords } = useAsked();
  const { change, pending } = useChange();

  const written = useWrittenIn({ own, shown: { ...part, hash } });

  const goOn = <TaskActionLabel>{t("Go on")}</TaskActionLabel>;

  const say = () =>
    change(() => sayWordsReadAction({ company, input: { textHash: written.said.hash, workId } }), {
      onReady: () => router.push(after),
      refusals: {
        wordsChanged: t({
          description: "A company changed its policy while somebody was reading it.",
          message: "Your company just changed these words. Read them again.",
        }),
      },
    });

  return (
    <TaskFrame
      exitHref={getGivenPath(company, workId)}
      footer={
        isRead ? (
          <EnterLink href={after} link={TeamsLink}>
            {goOn}
          </EnterLink>
        ) : (
          <EnterButton busy={pending} onClick={say}>
            {goOn}
          </EnterButton>
        )
      }
      headerTitle={title}
    >
      <h1 className="text-title text-balance">{companyWords.title}</h1>
      <WrittenIn {...written} />
      <CompanyWordsList part={written.said} />
    </TaskFrame>
  );
}
