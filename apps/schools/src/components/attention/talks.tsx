"use client";

import { getStudentPath } from "@/lib/school-paths";
import { type TalkRow } from "@zoonk/core/schools/attention/see-to-talk";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState } from "react";
import { getKindPicture } from "../look/kind-stickers";
import { Pager } from "../look/pager";
import { SchoolCover } from "../look/school-cover";
import { ListSkeleton } from "../student-app/list-skeleton";
import { AddSheet } from "./add-sheet";
import { AgreedTalks } from "./agreed-talks";
import { PlanSheet } from "./plan-sheet";
import { type Talks, bringTalkBackAction, endTalkAction, openTalksAction } from "./talk-actions";
import { TalkCover } from "./talk-cover";
import { toKey } from "./talk-key";
import { useNotice } from "./use-notice";
import { useTalkChange } from "./use-talk-change";

/** Null while it opens. */
function useTalks(schoolId: string) {
  const [seen, setSeen] = useState<Talks | "failed" | null>(null);

  const open = () =>
    void safeAsync(() => openTalksAction(schoolId)).then(({ data }) => setSeen(data ?? "failed"));

  const openFirst = useEffectEvent(open);

  useEffect(() => {
    openFirst();
  }, []);

  return { open, seen, setSeen };
}

/**
 * The week's list. It's opened here and not with the page, since each opening is written down, and what
 * somebody presses changes its own student instead of opening everything again.
 */
export function TalkList({ schoolId }: { schoolId: string }) {
  const t = useExtracted();
  const router = useRouter();
  const { open, seen, setSeen } = useTalks(schoolId);
  const [plannedKey, setPlannedKey] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  const [isAdding, setIsAdding] = useState(false);
  const { notice, openNotice } = useNotice();

  const readAgain = () => {
    setPlannedKey(null);
    open();
  };

  const { change } = useTalkChange(readAgain);

  const page = {
    back: { href: "/today", label: t("Today") },
    title: t({
      description: "Students the school's team talks about in its weekly meeting.",
      message: "To talk about this week",
    }),
  };

  if (seen === null) {
    return (
      <PlaceChildPage {...page}>
        <ListSkeleton />
      </PlaceChildPage>
    );
  }

  if (seen === "failed") {
    return (
      <PlaceChildPage {...page}>
        <Button className="self-start" onClick={open} variant="outline">
          {t("Try again")}
        </Button>
      </PlaceChildPage>
    );
  }

  const { canChange, languages, people, talks } = seen;
  const planned = talks.find((talk) => toKey(talk) === plannedKey);
  const undecided = talks.filter(({ state }) => state === "new" || state === "back");
  const agreed = talks.filter(({ state }) => state === "planned" || state === "done");
  const shown = undecided[at % Math.max(undecided.length, 1)];

  /** Null takes the row off the list. */
  const update = (changedTalk: TalkRow, changed: Partial<TalkRow> | null) => {
    const next = changed && { ...changedTalk, ...changed };

    // Two rows of one student became one thing to talk about, which the list knows how to put together.
    if (next && talks.some((talk) => talk !== changedTalk && toKey(talk) === toKey(next))) {
      open();
      return;
    }

    setSeen({
      ...seen,
      talks: talks.flatMap((talk) => (talk === changedTalk ? (next ?? []) : talk)),
    });
  };

  const end = (talk: TalkRow) => {
    const { nextStep, personId } = talk;

    change(() => endTalkAction({ nextStep, personId }), {
      onDone: ({ endedIds }) => {
        setPlannedKey(null);
        update(talk, null);

        showSuccessToast(t("Taken off the list"), {
          label: t("Undo"),
          onClick: () =>
            change(() => bringTalkBackAction({ endedIds, personId }), { onDone: open }),
        });
      },
    });
  };

  return (
    <PlaceChildPage
      {...page}
      action={
        canChange && (
          <Button
            aria-haspopup="dialog"
            onClick={() => setIsAdding(true)}
            size="lg"
            variant="outline"
          >
            <PlusIcon aria-hidden="true" data-icon="inline-start" />
            {t({ description: "Puts a student on the week's list.", message: "Student" })}
          </Button>
        )
      }
    >
      {talks.length === 0 && (
        <CoverShelf>
          <SchoolCover
            picture={getKindPicture("nothing")}
            title={t("Nobody to talk about this week")}
          />
        </CoverShelf>
      )}
      <div className="flex flex-col gap-10">
        {shown && (
          <CoverShelf>
            <TalkCover
              canChange={canChange}
              key={toKey(shown)}
              languages={languages}
              onChange={(changed) => update(shown, changed)}
              onPlan={() => setPlannedKey(toKey(shown))}
              onStale={readAgain}
              pager={
                <Pager
                  current={(at % undecided.length) + 1}
                  of={undecided.length}
                  open={{ onClick: () => setAt(at + 1) }}
                />
              }
              talk={shown}
            />
          </CoverShelf>
        )}
        <AgreedTalks
          canChange={canChange}
          onChange={update}
          onOpen={(talk) =>
            canChange ? setPlannedKey(toKey(talk)) : router.push(getStudentPath(talk.personId))
          }
          onStale={readAgain}
          talks={agreed}
        />
      </div>
      {planned && (
        <PlanSheet
          onClose={() => setPlannedKey(null)}
          onEnd={() => end(planned)}
          onNotice={
            planned.canRefer
              ? () => void openNotice(planned.personId, () => setPlannedKey(null))
              : null
          }
          onPlanned={(plan) => {
            update(planned, { ...plan, lookAgainOn: null, state: "planned" });
            setPlannedKey(null);
          }}
          onStale={readAgain}
          people={people}
          talk={planned}
        />
      )}
      {isAdding && (
        <AddSheet
          onAdded={() => {
            setIsAdding(false);
            open();
          }}
          onClose={() => setIsAdding(false)}
          schoolId={schoolId}
        />
      )}
      {notice}
    </PlaceChildPage>
  );
}
