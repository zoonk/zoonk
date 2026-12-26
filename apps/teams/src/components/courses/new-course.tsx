"use client";

import { BOX_CLASSES } from "@/components/app/box-link";
import { readCarriedNeed } from "@/components/library/carried-need";
import { useChange } from "@/components/use-change";
import { useRequestId } from "@/components/use-request-id";
import { sortNeedAction, startCourseAction } from "@/lib/actions/training-actions";
import { getDraftPath } from "@/lib/training-paths";
import { type Sorted } from "@zoonk/core/teams/trainings/sort-need";
import { toTitle } from "@zoonk/core/teams/try/tried";
import { CompanyBoxButton } from "@zoonk/learn/company/problem-box";
import { AttachedChips } from "@zoonk/learn/onboarding/entry/attached-chips";
import { ComposerBox } from "@zoonk/learn/onboarding/entry/goal-box";
import { useGoalFieldAction } from "@zoonk/learn/onboarding/entry/goal-field";
import { Paperclip } from "@zoonk/learn/onboarding/entry/paperclip";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ChosenWay } from "./chosen-way";
import { StartFrom } from "./start-from";
import { type Picked, useCourseMaterial } from "./use-course-material";
import { useCourseRefusals } from "./use-refusals";
import { type WritingCost } from "./writing-price";

const MOST_DOCUMENTS = 10;
const MAX_TITLE = 80;

export type Found = { sorted: Sorted; words: string };

/** A document says enough by itself: the course is about it, and is called what it is until somebody names it. */
function fromDocument({ title }: Pick<Picked, "title">): Found {
  const name = title.replace(/\.[a-z0-9]{2,5}$/iu, "").slice(0, MAX_TITLE);
  const sorted: Sorted = { chapters: [], language: null, law: null, title: name, way: "own" };
  return { sorted, words: "" };
}

/**
 * What they typed on the page before, or a subject they pressed there: we have no course on it, or they'd be on its
 * page. So it isn't asked again, and nobody has to read it.
 */
function fromNeed(need: string): Found {
  const sorted: Sorted = {
    chapters: [],
    language: null,
    law: null,
    title: toTitle(need),
    way: "own",
  };

  return { sorted, words: need };
}

/** What it would make is shown, with its price, before a word is written. */
export function NewCourse({
  company,
  cost,
  documents,
  picked = null,
  planned = null,
}: {
  company: string;
  cost: WritingCost;
  documents: readonly Picked[];
  picked?: Picked | null;
  /** The course they saw for a sentence before they had a company, so nobody reads it twice. */
  planned?: { found: Found; need: string } | null;
}) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = useCourseRefusals();
  const material = useCourseMaterial(company, picked);
  const { change, pending } = useChange();
  const { toRequestId } = useRequestId();

  const [found, setFound] = useState(() => {
    if (picked) {
      return fromDocument(picked);
    }

    const need = readCarriedNeed();

    if (planned && planned.need === need) {
      return planned.found;
    }

    return need ? fromNeed(need) : null;
  });

  // The form resets to these as it sends, so words that don't go stay in the box.
  const [heldWords, setHeldWords] = useState(readCarriedNeed);

  const [firstItem] = material.items;

  const sort = (words: string) => {
    setHeldWords(words);

    if (words === "") {
      setFound(firstItem ? fromDocument(firstItem) : null);
      return;
    }

    change(() => sortNeedAction(company, { hasDocuments: material.items.length > 0, words }), {
      onReady: (sorted) => setFound({ sorted, words }),
      refusals,
    });
  };

  const goal = useGoalFieldAction({ canSendEmpty: firstItem !== undefined, onSend: sort });

  const write = ({ title }: Pick<Sorted, "title">, words: string) => {
    change(
      async () => {
        const documentIds = await material.send();

        return documentIds
          ? startCourseAction(company, {
              documentIds,
              requestId: toRequestId([title, words, documentIds]),
              title,
              words,
            })
          : ({ status: "notFound" } as const);
      },
      { onReady: ({ trainingId }) => router.push(getDraftPath({ company, trainingId })), refusals },
    );
  };

  const continueLabel = t({
    description: "Beside what a team has to learn: shows what it would make and its price.",
    message: "Continue",
  });

  return (
    <>
      <ComposerBox
        autoFocusOnPointer
        classNames={BOX_CLASSES}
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
              onRemove={
                pending
                  ? undefined
                  : (id) => {
                      material.remove(id);
                      // What it would make was read with it.
                      setFound(null);
                    }
              }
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
          label={t("Add a file")}
          onFiles={material.addFiles}
        />
        {found ? (
          // It says what it would make, so writing that is the page's one main action.
          <Button size="lg" type="submit" variant="outline">
            {continueLabel}
          </Button>
        ) : (
          <CompanyBoxButton busy={pending}>{continueLabel}</CompanyBoxButton>
        )}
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
        <StartFrom
          canWrite={cost.kind !== "noPlan"}
          company={company}
          documents={documents}
          material={material}
        />
      )}
    </>
  );
}
