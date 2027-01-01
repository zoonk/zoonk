"use client";

import { getGivePath } from "@/lib/school-paths";
import { type WritingTaskContent } from "@zoonk/core/schools/library/writing-task-content";
import { MAX_PROMPT } from "@zoonk/core/schools/work/file-answers";
import { type WritingIdea } from "@zoonk/core/schools/work/get-texts-to-give";
import { type ToGive } from "@zoonk/core/schools/work/get-to-give";
import { type giveWork } from "@zoonk/core/schools/work/give-work";
import { type Rubrics } from "@zoonk/core/schools/writing/see-rubrics";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { PaperclipIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { Door, Doors } from "../look/doors";
import { TextKindField } from "../writing/text-kind-field";
import { TextsFirstFields } from "../writing/texts-first-fields";
import { AudienceField } from "./audience-field";
import { DueField } from "./due-field";
import { useGiveDraft } from "./give-draft";
import { nameOwnWork } from "./name-own-work";
import { type OwnWork, OwnWorkSheet } from "./own-work-fields";
import { useGiveWork } from "./use-give-work";

type Work = z.input<typeof giveWork.input>["work"];

const NEW_TEXT = { author: null, source: null, text: "", textId: null, title: "" };

/** Null while something is still missing. */
function toWork({ own, title }: { own: OwnWork; title: string }): Work | null {
  const { accepts, make, prompt, rubric, textKind, texts } = own;

  if (!prompt.trim()) {
    return null;
  }

  const shared = {
    prompt,
    // An author's words are the library's to say, so only which one it is goes back.
    texts: texts
      .filter(({ text }) => text.trim())
      .map(({ text, textId, title: name }) =>
        textId ? { textId } : { text, title: name || title },
      ),
    title,
  };

  return make === "writing"
    ? {
        ...shared,
        kind: "writing",
        rubric: rubric.filter(({ criterion }) => criterion.trim()),
        textKind: textKind === "any" || textKind === "own" ? null : textKind,
      }
    : { ...shared, accepts, kind: "file" };
}

/** What it starts with: nothing, or what the library wrote for a class to write. */
function startOwn({
  make,
  rubrics,
  task,
}: {
  make: OwnWork["make"];
  rubrics: Rubrics | null;
  task: WritingTaskContent | null;
}): OwnWork {
  return {
    accepts: ["photo", "text"],
    make,
    prompt: task?.request ?? "",
    rubric: rubrics?.ready.find(({ kind }) => kind === task?.kind)?.points ?? [],
    textKind: task?.kind ?? "any",
    texts: task?.texts ?? [],
    title: task?.title ?? "",
  };
}

/** What the box answers, which is the page's title too. */
function useQuestions(): Record<OwnWork["make"], string> {
  const t = useExtracted();

  return {
    file: t({
      description: "A teacher's own work for a class, as the question its box answers.",
      message: "What should they do?",
    }),
    writing: t({
      description: "A text for a class to write, as the question its box answers.",
      message: "What should they write?",
    }),
  };
}

/** Something in the teacher's own words, or in ours for them to change: one box, and the rest already filled in. */
export function GiveOwn({
  back,
  classId,
  classSubjectId,
  forIds,
  given,
  ideas,
  make,
  rubrics,
  task,
  taskId,
}: {
  taskId?: string;
  back: { href: string; label: string };
  classId: string;
  classSubjectId: string;
  /** Whom the teacher came here for, by person. */
  forIds: readonly string[];
  given: ToGive;
  /** Ours, to start from. */
  ideas: readonly WritingIdea[];
  make: OwnWork["make"];
  /** What a text could be read for. Null for anything else. */
  rubrics: Rubrics | null;
  /** The one of ours they started from. */
  task: WritingTaskContent | null;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { give, isGiving, problem } = useGiveWork({ classId });

  const { audience, dueOn, giving, hasDestination, setAudience, setDueOn, these, to } =
    useGiveDraft({ forIds, given, work: { classId, make, subjectId: classSubjectId, taskId } });

  const [own, setOwn] = useState(() => startOwn({ make, rubrics, task }));
  const [isChanging, setIsChanging] = useState(false);
  const change = (next: Partial<OwnWork>) => setOwn((now) => ({ ...now, ...next }));
  const title = own.title.trim() || nameOwnWork({ locale, prompt: own.prompt });
  const work = toWork({ own, title });
  const hasIdeas = ideas.length > 0 && !task;

  const question = useQuestions()[make];

  return (
    <PlaceChildPage
      back={
        task && !hasDestination
          ? back
          : {
              href: getGivePath({ ...to, classId, subjectId: classSubjectId }),
              label: t("Give work"),
            }
      }
      bar={
        <BottomBar note={problem && <ChangeSaveError>{problem.words}</ChangeSaveError>}>
          <BottomBarActions>
            <Button onClick={() => setIsChanging(true)} size="xl" variant="outline">
              {t({ description: "Opens what can be changed.", message: "Change it" })}
            </Button>
            <EnterButton
              busy={isGiving}
              disabled={!giving || work === null}
              onClick={() =>
                giving &&
                work &&
                give({ classSubjectId, dueOn, enrollmentIds: audience ?? [], work }, giving.said)
              }
            >
              {giving?.button ?? t("Give work")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      title={question}
    >
      <div
        className={cn(
          "flex flex-col gap-8",
          hasIdeas && "lg:grid lg:grid-cols-[3fr_2fr] lg:gap-14",
        )}
      >
        <div className="flex max-w-3xl min-w-0 flex-col gap-4">
          <div className="relative">
            <Textarea
              aria-label={question}
              autoFocus={!task}
              className="min-h-40 pb-14 text-base leading-7"
              maxLength={MAX_PROMPT}
              onChange={(event) => change({ prompt: event.target.value })}
              value={own.prompt}
            />
            <Button
              className="text-muted-foreground absolute inset-s-1 bottom-1"
              onClick={() => change({ texts: [...own.texts, NEW_TEXT] })}
              size="lg"
              variant="ghost"
            >
              <PaperclipIcon aria-hidden="true" data-icon="inline-start" />
              {t({
                description: "[button] Adds a text the class reads before it does what's asked.",
                message: "A text to read first",
              })}
            </Button>
          </div>
          <TextsFirstFields onChange={(texts) => change({ texts })} texts={own.texts} />
          <div className="flex flex-wrap gap-2">
            <AudienceField audience={audience} given={given} onPick={setAudience} these={these} />
            <DueField dueOn={dueOn} given={given} onPick={setDueOn} />
            {rubrics && (
              <TextKindField
                onChange={change}
                rubric={own.rubric}
                rubrics={rubrics}
                textKind={own.textKind}
              />
            )}
          </div>
        </div>
        {hasIdeas && (
          <PageSection>
            <PageSectionTitle>
              {t({
                description: "Over a few things to write that Zoonk wrote for a class's topics.",
                message: "Or one of ours",
              })}
            </PageSectionTitle>
            <Doors>
              {ideas.map(({ id, picture, title: name }) => (
                <Door
                  key={id}
                  open={{
                    href: getGivePath({ classId, ...to, subjectId: classSubjectId, taskId: id }),
                  }}
                  title={name}
                  {...(picture ? { picture } : { kind: "writing" })}
                />
              ))}
            </Doors>
          </PageSection>
        )}
      </div>
      {isChanging && (
        <OwnWorkSheet
          onChange={change}
          onClose={() => setIsChanging(false)}
          shownTitle={title}
          work={own}
        />
      )}
    </PlaceChildPage>
  );
}
