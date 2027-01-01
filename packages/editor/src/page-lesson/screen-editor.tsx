"use client";

import { toActionUrl } from "@zoonk/core/brands/lesson-drafts/action-address";
import {
  type DraftScreen,
  type LessonDraft,
  type ScreenOf,
} from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { FieldError } from "@zoonk/ui/components/field";
import { useExtracted } from "next-intl";
import { BarsScreen } from "./bars-screen";
import { CodeScreen } from "./code-screen";
import { CompareScreen } from "./compare-screen";
import { LineField } from "./line-field";
import { PictureScreen } from "./picture-screen";
import { SortScreen } from "./sort-screen";
import { TryScreen } from "./try-screen";
import { type ClipCrop } from "./use-lesson-files";
import { type LessonPictures } from "./use-pictures";
import { type Tell } from "./use-problems";
import { type WrittenDraft } from "./use-saved-draft";
import { useLineWords } from "./use-screen-words";
import { WhichScreen } from "./which-screen";

type Edit = (write: (screen: DraftScreen) => DraftScreen) => void;

function toEdit<Type extends DraftScreen["type"]>(edit: Edit, type: Type) {
  return (change: Partial<Omit<ScreenOf<Type>, "id" | "type">>) =>
    edit((screen) => (screen.type === type ? { ...screen, ...change } : screen));
}

function useQuestionWords() {
  const t = useExtracted();

  return {
    bars: {
      example: t({
        description:
          "Example of the line over a chart in a lesson that sells an invoicing product.",
        message: "A reminder more than doubles who pays on time.",
      }),
      label: t({
        description: "Asks for the one line over a small bar chart.",
        message: "What do the bars say?",
      }),
    },
    compare: {
      example: t({
        description: "Example of the line over a comparison of ways to get invoices paid.",
        message: "Two ways to get paid",
      }),
      label: t({
        description: "Asks for the one line over a comparison of ways to do something.",
        message: "What are you comparing?",
      }),
    },
    sort: {
      example: t({
        description: "Example of a question whose answer is putting late invoices into groups.",
        message: "What does each late invoice need?",
      }),
      label: t({
        description: "Asks for a question people answer by putting cases into groups.",
        message: "What do they decide?",
      }),
    },
    try: {
      example: t({
        description:
          "Example of a surprising question that opens a lesson on why an invoicing product is worth it.",
        message: "How many invoices get paid late?",
      }),
      label: t({
        description: "Asks for a question that opens a lesson, with an answer people don't expect.",
        message: "What would surprise them?",
      }),
    },
    which: {
      example: t({
        description: "Example of a question whose answers are two pictures of an invoice.",
        message: "Which one gets paid sooner?",
      }),
      label: t({
        description: "Asks for a question whose answers are two pictures, one of them right.",
        message: "What do people get wrong?",
      }),
    },
  };
}

function PictureEditor({
  draft: { action, kind, language, screens },
  edit,
  line,
  onCropClip,
  onFiles,
  pictures,
  screen,
  tell,
  theirsAt,
}: {
  draft: LessonDraft;
  edit: Edit;
  line: LineProps;
  onCropClip: (crop: ClipCrop) => Promise<boolean>;
  onFiles: (files: File[]) => void;
  pictures: LessonPictures;
  screen: ScreenOf<"picture">;
  tell: Tell;
  theirsAt: WrittenDraft["theirsAt"];
}) {
  const index = screens.findIndex(({ id }) => id === screen.id);
  const isLast = index > 0 && index === screens.length - 1;
  const isUnderButton = isLast && toActionUrl(action.url) !== null;
  const change = toEdit(edit, "picture");

  const place = index === 0 ? "first" : "middle";
  const words = useLineWords({ kind, place: isLast ? "last" : place });

  const teaches =
    kind === "howTo" &&
    place === "middle" &&
    !isLast &&
    !screens.some((row) => row.type === "picture" && row.ring);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start lg:gap-10">
      <PictureScreen
        key={screen.id}
        onChange={change}
        onCropClip={onCropClip}
        onFiles={onFiles}
        pictures={pictures}
        // Under the last picture there's a button to press, so nothing on it is ringed.
        screen={isUnderButton ? { ...screen, ring: null } : screen}
        rings={!isUnderButton}
        teaches={teaches}
        tell={tell}
        theirsAt={(field) => theirsAt(screen.id, "place", field)}
      />
      <LineField
        {...line}
        {...words}
        language={language}
        onChange={(text) => change({ text })}
        problem={tell("text")}
        value={screen.text}
      />
    </div>
  );
}

type LineProps = Pick<React.ComponentProps<typeof LineField>, "onEnter" | "theirs" | "tools">;

function WordedEditor({
  draft: { language },
  edit,
  line,
  onOptionFiles,
  pictures,
  screen,
  tell,
}: {
  draft: LessonDraft;
  edit: Edit;
  line: LineProps;
  onOptionFiles: (optionId: string, files: File[]) => void;
  pictures: LessonPictures;
  screen: Exclude<DraftScreen, { type: "code" | "picture" }>;
  tell: Tell;
}) {
  const words = useQuestionWords();
  const isAsking = "question" in screen;

  const field = (
    <LineField
      {...line}
      {...words[screen.type]}
      language={language}
      onChange={(text) =>
        edit((now) => ({ ...now, ...("question" in now ? { question: text } : { text }) }))
      }
      problem={tell(isAsking ? "question" : "text")}
      value={isAsking ? screen.question : screen.text}
    />
  );

  return (
    <div className="max-w-column flex w-full flex-col gap-5">
      {field}
      {screen.type === "bars" && (
        <BarsScreen
          language={language}
          onChange={toEdit(edit, "bars")}
          screen={screen}
          tell={tell}
        />
      )}
      {screen.type === "compare" && (
        <CompareScreen
          language={language}
          onChange={toEdit(edit, "compare")}
          screen={screen}
          tell={tell}
        />
      )}
      {screen.type === "sort" && (
        <SortScreen
          language={language}
          onChange={toEdit(edit, "sort")}
          screen={screen}
          tell={tell}
        />
      )}
      {screen.type === "try" && (
        <TryScreen language={language} onChange={toEdit(edit, "try")} screen={screen} tell={tell} />
      )}
      {screen.type === "which" && (
        <WhichScreen
          language={language}
          onChange={toEdit(edit, "which")}
          onFiles={onOptionFiles}
          pictures={pictures}
          screen={screen}
          tell={tell}
        />
      )}
    </div>
  );
}

export function ScreenEditor({
  onCropClip,
  onEnter,
  onFiles,
  onOptionFiles,
  pictures,
  screen,
  tell,
  tools,
  written: { draft, editScreen, theirsAt },
}: {
  onCropClip: (crop: ClipCrop) => Promise<boolean>;
  onEnter: () => void;
  onFiles: (files: File[]) => void;
  onOptionFiles: (optionId: string, files: File[]) => void;
  pictures: LessonPictures;
  screen: DraftScreen;
  tell: Tell;
  tools: React.ReactNode;
  written: Pick<WrittenDraft, "draft" | "editScreen" | "theirsAt">;
}) {
  const edit: Edit = (write) => editScreen(screen.id, write);

  const line = {
    onEnter,
    theirs: theirsAt(screen.id, "question" in screen ? "question" : "text"),
    tools,
  };

  const problem = tell("screen");

  return (
    <div className="flex flex-col gap-4">
      {problem && <FieldError>{problem}</FieldError>}
      {screen.type === "picture" && (
        <PictureEditor
          draft={draft}
          edit={edit}
          line={line}
          onCropClip={onCropClip}
          onFiles={onFiles}
          pictures={pictures}
          screen={screen}
          tell={tell}
          theirsAt={theirsAt}
        />
      )}
      {screen.type === "code" && (
        <CodeScreen
          isFirst={draft.screens[0]?.id === screen.id}
          key={screen.id}
          language={draft.language}
          line={line}
          onChange={toEdit(edit, "code")}
          screen={screen}
          tell={tell}
          theirsAt={(...path) => theirsAt(screen.id, ...path)}
        />
      )}
      {screen.type !== "picture" && screen.type !== "code" && (
        <WordedEditor
          draft={draft}
          edit={edit}
          line={line}
          onOptionFiles={onOptionFiles}
          pictures={pictures}
          screen={screen}
          tell={tell}
        />
      )}
    </div>
  );
}
