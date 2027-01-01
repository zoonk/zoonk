"use client";

import { getShowLessonPath } from "@/lib/school-paths";
import { type FileTopic } from "@zoonk/core/schools/library/teacher-file";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { LockIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Door, Doors } from "../look/doors";
import { getKindPicture } from "../look/kind-stickers";
import { KindPicture } from "../look/picture";
import { ThingHead } from "../look/thing-head";
import { PlanSheet } from "../plan/plan-sheet";
import { TopicToggle } from "./topic-toggle";
import { type Found, type OwnLessonsMaker, pickFirst } from "./use-own-lessons";

const PICTURE_SIZE = 80;

function hasOwn(picked: readonly number[], topics: readonly FileTopic[]): boolean {
  return picked.some((index) => topics[index]?.is === "own");
}

/** What only the file has goes nowhere before its teacher says it's theirs to use. */
function AskWhose({
  onAnswer,
  onClose,
}: {
  onAnswer: (isTheirs: boolean) => void;
  onClose: () => void;
}) {
  const t = useExtracted();

  return (
    <PlanSheet
      foot={
        <div className="flex w-full flex-col gap-2">
          <Button onClick={() => onAnswer(true)} size="xl" variant="outline">
            {t("Yes, I wrote it or may use it")}
          </Button>
          <Button onClick={() => onAnswer(false)} size="xl" variant="outline">
            {t("No, leave out what’s only in it")}
          </Button>
        </div>
      }
      kind="worksheet"
      onClose={onClose}
      title={t("Is this file yours to use?")}
    >
      {null}
    </PlanSheet>
  );
}

/** What's there already for what a file teaches, and what can be made, to pick from. */
export function FoundInFile({
  found,
  maker: { isMaking, make, startOver },
}: {
  found: Found;
  maker: OwnLessonsMaker;
}) {
  const t = useExtracted();
  const { classId, for: whose, name, title, topics } = found;
  const [picked, setPicked] = useState<readonly number[]>(() => pickFirst(found));
  const [isAsking, setIsAsking] = useState(false);

  const ready = [
    ...new Map(topics.flatMap(({ lessons }) => lessons).map((one) => [one.id, one])).values(),
  ];

  const toMake = topics.flatMap((topic, index) => (topic.is === "ready" ? [] : [{ index, topic }]));

  const answer = (isTheirs: boolean) => {
    const kept = picked.filter((index) => isTheirs || topics[index]?.is !== "own");
    setIsAsking(false);
    setPicked(kept);

    if (kept.length > 0) {
      make({ mayUse: isTheirs, picked: kept });
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <ThingHead
        art={<KindPicture kind="worksheet" size={PICTURE_SIZE} />}
        line={t({
          description: "[class] Which class something a teacher brought is for, such as “For 7B”.",
          message: "For {name}",
          values: { name: whose.name },
        })}
        readout={
          <Button aria-label={t("Start over")} onClick={startOver} size="icon-lg" variant="ghost">
            <XIcon aria-hidden="true" />
          </Button>
        }
        title={title || name}
      />
      {topics.length === 0 && (
        <p className="text-base" role="status">
          {t("We didn’t find anything to teach here.")}
        </p>
      )}
      {ready.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({ description: "[heading] Lessons that can be used now.", message: "Ready now" })}
          </PageSectionTitle>
          <Doors>
            {ready.map((lesson) => (
              <Door
                key={lesson.id}
                kind="lesson"
                open={{
                  href: getShowLessonPath({
                    classId,
                    lessonId: lesson.id,
                    subjectId: whose.classSubjectId,
                  }),
                }}
                title={lesson.title}
              />
            ))}
          </Doors>
        </PageSection>
      )}
      {toMake.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description: "[heading] Lessons that aren't there yet and can be made.",
              message: "We can make",
            })}
          </PageSectionTitle>
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            {toMake.map(({ index, topic }) => (
              <TopicToggle
                isOn={picked.includes(index)}
                key={topic.title}
                mark={
                  topic.is === "own" && (
                    <LockIcon
                      aria-label={t({
                        description: "A lesson nobody outside the teacher's school can see.",
                        message: "Only at your school",
                      })}
                      className="text-muted-foreground size-4"
                      role="img"
                    />
                  )
                }
                onChange={(isOn) =>
                  setPicked(isOn ? [...picked, index] : picked.filter((one) => one !== index))
                }
                picture={getKindPicture("lesson")}
                title={topic.title}
              />
            ))}
          </ul>
        </PageSection>
      )}
      {toMake.length > 0 && (
        <BottomBar>
          <BottomBarActions>
            <EnterButton
              busy={isMaking}
              disabled={picked.length === 0}
              onClick={() =>
                hasOwn(picked, topics)
                  ? setIsAsking(true)
                  : make({ mayUse: false, picked: [...picked] })
              }
            >
              {t({
                description: "[button] Asks for the lessons a teacher picked from their file.",
                message: "{count, plural, one {Make the lesson} other {Make # lessons}}",
                values: { count: Math.max(picked.length, 1) },
              })}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      )}
      {isAsking && <AskWhose onAnswer={answer} onClose={() => setIsAsking(false)} />}
    </div>
  );
}
