"use client";

import { readCarriedNeed } from "@/components/library/carried-need";
import { useChange } from "@/components/use-change";
import { sortNeedAction, startCourseAction } from "@/lib/actions/training-actions";
import { getDraftPath } from "@/lib/training-paths";
import { type Sorted } from "@zoonk/core/teams/trainings/sort-need";
import { COMPANY_BOX_CLASSES, CompanyBoxButton } from "@zoonk/learn/company/problem-box";
import { AttachedChips } from "@zoonk/learn/onboarding/entry/attached-chips";
import { ComposerBox } from "@zoonk/learn/onboarding/entry/goal-box";
import { useGoalFieldAction } from "@zoonk/learn/onboarding/entry/goal-field";
import { Paperclip } from "@zoonk/learn/onboarding/entry/paperclip";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { PaperclipIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { ChosenWay } from "./chosen-way";
import { StartFrom } from "./start-from";
import { type Picked, useCourseMaterial } from "./use-course-material";
import { useCourseRefusals } from "./use-refusals";
import { type WritingCost } from "./writing-price";

const MOST_DOCUMENTS = 10;

export type Found = { sorted: Sorted; words: string };

/** One sentence, and a file if there is one. What it would make is shown, with its price, before a word is written. */
export function NewCourse({
  company,
  cost,
  documents,
  planned = null,
}: {
  company: string;
  cost: WritingCost;
  /** The company's own, to pick from. */
  documents: readonly Picked[];
  /** The course they saw for a sentence before they had a company, so nobody reads it twice. */
  planned?: { found: Found; need: string } | null;
}) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = useCourseRefusals();
  const material = useCourseMaterial(company);
  const { change, pending } = useChange();

  const [found, setFound] = useState(() =>
    planned && planned.need === readCarriedNeed() ? planned.found : null,
  );

  // The form resets to these as it sends, so words that don't go stay in the box.
  const [heldWords, setHeldWords] = useState(readCarriedNeed);
  const asked = useRef<{ id: string; what: string } | null>(null);

  const sort = (words: string) => {
    setHeldWords(words);

    change(() => sortNeedAction(company, { hasDocuments: material.items.length > 0, words }), {
      onReady: (sorted) => setFound({ sorted, words }),
      refusals,
    });
  };

  /** The same course asked for twice is written once. Another one, after going back, is a new one. */
  const toRequestId = (what: string) => {
    if (asked.current?.what !== what) {
      asked.current = { id: crypto.randomUUID(), what };
    }

    return asked.current.id;
  };

  const goal = useGoalFieldAction({ onSend: sort });

  const write = ({ title }: Pick<Sorted, "title">, words: string) => {
    change(
      async () => {
        const documentIds = await material.send();

        return documentIds
          ? startCourseAction(company, {
              documentIds,
              requestId: toRequestId(JSON.stringify([title, words, documentIds])),
              title,
              words,
            })
          : ({ status: "notFound" } as const);
      },
      { onReady: ({ trainingId }) => router.push(getDraftPath({ company, trainingId })), refusals },
    );
  };

  return (
    <>
      <ComposerBox
        autoFocusOnPointer
        classNames={COMPANY_BOX_CLASSES}
        defaultValue={heldWords}
        example={t({
          description:
            "The empty box's example on a company's New course page, after “Our team needs”.",
          message: "to handle refunds after 30 days the new way…",
        })}
        goal={goal}
        label={t({
          description:
            "Starts the sentence somebody finishes with what their team has to learn: “Our team needs to handle refunds”, “Our team needs better Excel”.",
          message: "Our team needs",
        })}
        material={
          material.chips.length > 0 && (
            <AttachedChips
              items={material.chips}
              onRemove={pending ? undefined : material.remove}
            />
          )
        }
        onDropFiles={material.addFiles}
        readOnly={pending}
      >
        <Paperclip
          canAttach
          full={pending || material.items.length >= MOST_DOCUMENTS}
          onAsk={() => {
            /* empty */
          }}
          onFiles={material.addFiles}
          size="lg"
        >
          <span className="text-muted-foreground flex items-center gap-1.5">
            <PaperclipIcon aria-hidden="true" className="size-5 shrink-0 sm:size-4" />
            <span className="max-sm:sr-only">{t("Add a file")}</span>
          </span>
        </Paperclip>
        <CompanyBoxButton busy={pending && !found}>
          {t({
            description: "Beside what a team has to learn: shows what it would make and its price.",
            message: "Continue",
          })}
        </CompanyBoxButton>
      </ComposerBox>
      {found ? (
        <ChosenWay
          busy={pending}
          company={company}
          cost={cost}
          fileNames={material.items.map(({ title }) => title)}
          onWrite={write}
          {...found}
        />
      ) : (
        <StartFrom company={company} documents={documents} material={material} />
      )}
    </>
  );
}
