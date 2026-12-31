"use client";

import {
  type DraftScreen,
  type LessonDraft,
  type ScreenOf,
} from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { FieldError } from "@zoonk/ui/components/field";
import { useExtracted } from "next-intl";
import { BarsScreen } from "./bars-screen";
import { CompareScreen } from "./compare-screen";
import { LineField } from "./line-field";
import { PictureScreen } from "./picture-screen";
import { TryScreen } from "./try-screen";
import { type ClipCrop } from "./use-lesson-files";
import { type LessonPictures } from "./use-pictures";
import { type Tell } from "./use-problems";
import { type WrittenDraft } from "./use-saved-draft";
import { useLineWords } from "./use-screen-words";
import { WhichScreen } from "./which-screen";

type Edit = (write: (screen: DraftScreen) => DraftScreen) => void;

/** Changes a screen only while it's still of the kind it was when it was drawn. */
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
  draft: { kind, language, screens },
  edit,
  line,
  onCropClip,
  onFiles,
  pictures,
  screen,
  tell,
}: {
  draft: LessonDraft;
  edit: Edit;
  line: LineProps;
  onCropClip: (crop: ClipCrop) => Promise<boolean>;
  onFiles: (files: File[]) => void;
  pictures: LessonPictures;
  screen: ScreenOf<"picture">;
  tell: Tell;
}) {
  const index = screens.findIndex(({ id }) => id === screen.id);
  const isLast = index > 0 && index === screens.length - 1;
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
        problem={tell("picture")}
        // Under the last picture there's a button to press, so nothing on it is ringed.
        screen={isLast ? { ...screen, ring: null } : screen}
        rings={!isLast}
        teaches={teaches}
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

/** The one line of a screen without a picture is over what it shows, as it is in the lesson. */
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
  screen: Exclude<DraftScreen, { type: "picture" }>;
  tell: Tell;
}) {
  const words = useQuestionWords();
  const isGuess = screen.type === "try" || screen.type === "which";

  const field = (
    <LineField
      {...line}
      {...words[screen.type]}
      language={language}
      onChange={(text) =>
        edit((now) => ({ ...now, ...("question" in now ? { question: text } : { text }) }))
      }
      problem={tell(isGuess ? "question" : "text")}
      value={isGuess ? screen.question : screen.text}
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
        <CompareScreen onChange={toEdit(edit, "compare")} screen={screen} tell={tell} />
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

/** One screen of the lesson, open to change. */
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
      {screen.type === "picture" ? (
        <PictureEditor
          draft={draft}
          edit={edit}
          line={line}
          onCropClip={onCropClip}
          onFiles={onFiles}
          pictures={pictures}
          screen={screen}
          tell={tell}
        />
      ) : (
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
