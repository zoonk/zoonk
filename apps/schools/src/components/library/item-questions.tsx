"use client";

import { getTestPath } from "@/lib/school-paths";
import { addToClassTestAction, readItemBankAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { type ItemQuestions } from "@zoonk/core/schools/tests/question-bank";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { SchoolLink } from "../app/school-link";
import { BankQuestions } from "../tests/bank-questions";
import { useBank } from "../tests/use-bank";
import { useTestReasons } from "../tests/use-test-reasons";
import { MakeFirstQuestions } from "./make-questions";

/** Puts a question in the test they're making for their class, or in a new one, and says once it's there. */
function AddToTest({
  addsTo: { classSubjectId, draft },
  itemId,
  subject,
}: {
  addsTo: NonNullable<ItemQuestions["addsTo"]>;
  itemId: string;
  subject: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange(useTestReasons());
  const [isAdded, setIsAdded] = useState(false);

  if (isAdded || draft?.itemIds.includes(itemId)) {
    return (
      <span className="flex size-9 items-center justify-center">
        <DoneMark className="size-5" />
        <span className="sr-only">
          {t({ description: "A question is in the test already.", message: "In the test" })}
        </span>
      </span>
    );
  }

  return (
    <Button
      aria-label={t("Add this question")}
      busy={pending}
      onClick={() =>
        change(
          () =>
            addToClassTestAction({
              classSubjectId,
              itemId,
              title: t({
                description: "A new test's name. {subject} is a school subject, such as Math.",
                message: "{subject} test",
                values: { subject },
              }),
            }),
          { onDone: () => setIsAdded(true) },
        )
      }
      size="icon"
      variant="outline"
    >
      <PlusIcon aria-hidden="true" />
    </Button>
  );
}

/** What the bank asks about one official code, and the test they're making from it. */
export function ItemQuestionsView({
  age,
  askedFor,
  code,
  itemId,
  picture,
  questions: { addsTo, bank },
  schoolId,
  subject,
}: {
  age: number | null;
  /** The class more would be written for, when none of theirs has this topic. */
  askedFor: string | null;
  /** Its official code, as a tag. */
  code: React.ReactNode;
  itemId: string;
  picture: LessonIcon | null;
  questions: ItemQuestions;
  schoolId: string;
  /** What their class calls the subject. */
  subject: string;
}) {
  const t = useExtracted();

  const from = useBank({
    first: bank,
    read: async ({ most, skillId }) => {
      const answer = await readItemBankAction({ age, askedFor, itemId, most, schoolId, skillId });
      return answer.status === "ready" ? answer.data : null;
    },
  });

  const draft = addsTo?.draft;

  return (
    <>
      <BankQuestions
        from={from}
        renderEmpty={(making) => (
          <MakeFirstQuestions
            chip={code}
            key={making.ids.join(" ")}
            making={making}
            onAsked={from.again}
            picture={picture}
          />
        )}
        renderEnd={(id) =>
          addsTo && <AddToTest addsTo={addsTo} itemId={id} key={id} subject={subject} />
        }
      />
      {draft && (
        <BottomBar>
          <BottomBarActions>
            <EnterLink href={getTestPath(draft.id)} link={SchoolLink}>
              {t({
                description: "Opens the test a teacher is making. {name} is its name.",
                message: "Open {name}",
                values: { name: draft.title },
              })}
            </EnterLink>
          </BottomBarActions>
        </BottomBar>
      )}
    </>
  );
}
