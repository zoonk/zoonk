"use client";

import { getSheetPages } from "@/lib/tests/sheet-pages";
import { readTestPaperAction } from "@/lib/tests/test-actions";
import { type PrintedQuestion, type TestOnPaper } from "@zoonk/core/schools/tests/see-paper";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ItemSupport } from "@zoonk/learn/questions/item-text";
import { useTrueFalseLabels } from "@zoonk/learn/questions/use-true-false-labels";
import { speakMath } from "@zoonk/learn/rich-text/math-speech";
import { useMathWords } from "@zoonk/learn/rich-text/use-spoken-text";
import { drawSheet } from "@zoonk/paper-scan/draw-sheet";
import { AnswerSheet } from "@zoonk/print/documents/answer-sheet";
import { TestKey } from "@zoonk/print/documents/test-key";
import { TestPaper } from "@zoonk/print/documents/test-paper";
import { PrintArea } from "@zoonk/print/print-area";
import { PrintNow } from "@zoonk/print/print-now";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { InLanguage } from "../app/in-language";

const LETTERS = ["A", "B", "C", "D", "E", "F"];
/** A picture beside a question, small enough to leave room for the next one. */
const PICTURE_MM = 70;
const NO_LETTER = "–";

function useToPrinted() {
  const { answerLabel } = useTrueFalseLabels("trueFalse");

  return ({ context, format, image, options, question, visual }: PrintedQuestion) => ({
    choices:
      format === "trueFalse" ? [answerLabel(true), answerLabel(false)] : (options ?? undefined),
    drawing: visual ? <ItemSupport context={null} image={null} visual={visual} /> : undefined,
    figure: image ? { alt: image.alt, src: image.url, width: PICTURE_MM } : undefined,
    text: [context, question].filter(Boolean).join("\n\n"),
  });
}

/** The whole class's tests in the class's order: each one's questions, then their own answer sheet. */
function TestSet({ paper }: { paper: TestOnPaper }) {
  const t = useExtracted();
  const language = useAppLocale();
  const words = useMathWords();
  const toPrinted = useToPrinted();

  const {
    className,
    layouts,
    minutes,
    number,
    paper: size,
    printed,
    school,
    sheets,
    title,
  } = paper;

  const crest = school.crestUrl ? { crest: school.crestUrl } : {};
  const look = { ...crest, name: school.name };
  const names = new Map(paper.students.map((one) => [one.enrollmentId, one.name.full]));

  // By their order: whoever has fewer questions gets the next letter, like anybody else.
  const versions = Object.keys(layouts);

  const versionName = (variant: string) =>
    t({
      description:
        "[test] One of the versions of a printed test, so neighbors don't share answers.",
      message: "Version {letter}",
      values: { letter: LETTERS[versions.indexOf(variant)] ?? variant },
    });

  return (
    <>
      {sheets.map(({ enrollmentId, isLarge, number: student, variant }) => {
        const name = enrollmentId ? (names.get(enrollmentId) ?? "") : null;
        const id = `test-${student}`;
        const details = [className, versionName(variant)];
        const clock = minutes ? [t("{minutes, number} min", { minutes })] : [];

        return (
          <div className="contents" key={id}>
            <TestPaper
              details={[...details, ...clock]}
              howTo={t("Mark your answers on the last page, the one with the circles.")}
              id={id}
              isInSet
              isLarge={isLarge}
              lang={language}
              paper={size}
              questions={(printed[variant] ?? []).map((question) => toPrinted(question))}
              school={look}
              speakMath={(latex) => speakMath({ latex, words })}
              student={name}
              title={title}
              writeName={t({
                description: "[profile-or-buddy-name] Where a student writes their name.",
                message: "Name",
              })}
            />
            {getSheetPages({ paper, variant }).map((page) => (
              <AnswerSheet
                alt={t("Circles to fill in, one row for each question")}
                details={[title, ...details]}
                drawing={drawSheet({
                  code: { student, test: number, version: variant.codePointAt(0) ?? 0 },
                  page,
                })}
                id={`${id}-sheet-${page.page}`}
                key={page.page}
                lang={language}
                paper={size}
                school={look}
                student={
                  name ??
                  `${t({ description: "[profile-or-buddy-name] Where a student writes their name.", message: "Name" })} ____________________`
                }
                words={page.header}
              />
            ))}
          </div>
        );
      })}
      <TestKey
        details={[className]}
        id="key"
        lang={language}
        paper={size}
        school={look}
        title={t({
          description: "The page with a test's right answers. {title} is the test's name.",
          message: "{title}: answers",
          values: { title },
        })}
        versions={Object.entries(layouts).map(([letter, rows]) => ({
          answers: rows.map(({ right }) => (right === null ? NO_LETTER : (LETTERS[right] ?? ""))),
          name: versionName(letter),
        }))}
      />
    </>
  );
}

/** The questions of a test nobody was given yet, on the page its students will get. */
function PreviewPages({ paper }: { paper: TestOnPaper }) {
  const t = useExtracted();
  const language = useAppLocale();
  const words = useMathWords();
  const toPrinted = useToPrinted();
  const { className, minutes, paper: size, printed, school, title } = paper;
  const [questions = []] = Object.values(printed);

  return (
    <TestPaper
      details={[className, ...(minutes ? [t("{minutes, number} min", { minutes })] : [])]}
      howTo={t("Mark your answers on the last page, the one with the circles.")}
      id="preview"
      lang={language}
      paper={size}
      questions={questions.map((question) => toPrinted(question))}
      school={{ name: school.name, ...(school.crestUrl && { crest: school.crestUrl }) }}
      speakMath={(latex) => speakMath({ latex, words })}
      student={null}
      title={title}
      writeName={t({
        description: "[profile-or-buddy-name] Where a student writes their name.",
        message: "Name",
      })}
    />
  );
}

/** A draft as paper, read once. Give it a new `key` when its questions change. */
export function PaperPreview({ assignmentId }: { assignmentId: string }) {
  const [paper, setPaper] = useState<TestOnPaper | null>(null);
  const onFailed = useEffectEvent(useChangeSaveFailed());

  useEffect(() => {
    let isCurrent = true;

    void safeAsync(() => readTestPaperAction(assignmentId)).then(({ data }) => {
      if (isCurrent && data) {
        setPaper(data);
      } else if (isCurrent) {
        onFailed();
      }
    });

    return () => {
      isCurrent = false;
    };
  }, [assignmentId]);

  return (
    <div className="bg-muted/60 rounded-2xl p-3 sm:p-8">
      {paper ? (
        <InLanguage language={paper.languages[0] ?? ""}>
          <PrintArea onScreen="paper">
            <PreviewPages paper={paper} />
          </PrintArea>
        </InLanguage>
      ) : (
        <Skeleton className="aspect-[1/1.414] w-full rounded-none" />
      )}
    </div>
  );
}

/** `print` reads the test as it was given and opens the print window. Keep `printing` on the page. */
export function usePrintTest(assignmentId: string): {
  isPreparing: boolean;
  print: () => void;
  printing: React.ReactNode;
} {
  const failed = useChangeSaveFailed();
  const [paper, setPaper] = useState<TestOnPaper | null>(null);
  const [isPreparing, startPreparing] = useTransition();

  const print = () =>
    startPreparing(async () => {
      const { data } = await safeAsync(() => readTestPaperAction(assignmentId));

      if (data) {
        setPaper(data);
      } else {
        failed();
      }
    });

  return {
    isPreparing: isPreparing || paper !== null,
    print,
    printing: paper && (
      <InLanguage language={paper.languages[0] ?? ""}>
        <PrintNow onDone={() => setPaper(null)}>
          <TestSet paper={paper} />
        </PrintNow>
      </InLanguage>
    ),
  };
}
