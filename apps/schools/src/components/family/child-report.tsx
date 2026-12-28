"use client";

import { type getReport } from "@zoonk/core/schools/families/get-family";
import { pickScale } from "@zoonk/core/schools/marks/kind-scale";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { readName } from "@zoonk/core/schools/places/read-name";
import { isMarked, toShare } from "@zoonk/core/schools/places/scale-values";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
  ROW_FOLD_CLASS,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { getTextDirection } from "@zoonk/utils/text-direction";
import { FileTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ResultText, useMarkText } from "../marks/mark-text";
import { MyYear } from "../marks/my-year";
import { TermHeading, TermMarks } from "../marks/term-marks";
import { SkillLine } from "../tests/skill-heading";
import { ReadAloudButton } from "./read-aloud-button";
import { SubjectName } from "./report-lines";

type Report = NonNullable<
  Extract<Awaited<ReturnType<typeof getReport>>, { data: unknown }>["data"]
>;

type Term = Report["terms"][number];
type Subject = Term["subjects"][number];
type Said = { language: string; words: string };

/** What the teacher wrote, put in the reader's language when it's still the same comment. */
function useSaid({ paper, words }: Report, term: Term | undefined) {
  const told = words.find(({ termKey }) => termKey === term?.key);

  const say = ({ comment, key }: Subject): Said | null => {
    const line = told?.lines.find(
      ({ original, subjectKey }) => subjectKey === key && original === comment,
    );

    if (told && line) {
      return { language: told.writtenIn, words: line.words };
    }

    return comment ? { language: paper.language, words: comment } : null;
  };

  return say;
}

function SubjectReport({
  name,
  paper: { habitScales, scales },
  said,
  subject: { gradeKey, key, parts, value },
}: {
  name: string;
  paper: Report["paper"];
  said: Said | null;
  subject: Subject;
}) {
  const toText = useMarkText();
  const scale = scales[gradeKey] ?? null;
  // Each skill and habit has a level of its own, which no result says.
  const levels = parts.filter(({ cell, weight }) => weight === 0 && cell.value !== null);
  const share = isMarked(scale) && value !== null ? toShare({ scale, value }) : null;

  return (
    <li className="flex flex-col gap-2.5">
      {said && (
        <p
          className="text-lg leading-snug font-medium wrap-anywhere whitespace-pre-line"
          dir={getTextDirection(said.language)}
          lang={said.language}
        >
          {said.words}
        </p>
      )}
      {share !== null && (
        <Meter className="h-2">
          <MeterFill className="bg-success" share={share} />
        </Meter>
      )}
      <span className="flex items-baseline justify-between gap-4">
        <SubjectName name={name} subjectKey={key} />
        {share !== null && (
          <span className="text-sm">
            <ResultText scale={scale} value={value} />
          </span>
        )}
      </span>
      {levels.length > 0 && (
        <ListGroup>
          {levels.map(({ cell, id, kind, title }) => (
            <ListRow key={id}>
              <ListRowContent>
                <ListRowTitle className="font-normal">{title}</ListRowTitle>
              </ListRowContent>
              <ListRowTrailing className="text-foreground font-sans">
                {toText(pickScale({ gradeKey, habitScales, kind, scales }), cell.value)}
              </ListRowTrailing>
            </ListRow>
          ))}
        </ListGroup>
      )}
    </li>
  );
}

/** How a test went, and a press away what they got of each skill it asked. */
function TestRow({ test: { outOf, points, skills, title } }: { test: Report["tests"][number] }) {
  const t = useExtracted();
  const format = useFormatNumber();

  const row = (
    <>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>
        {t("{points} of {all}", { all: format(outOf), points: format(points) })}
      </ListRowTrailing>
    </>
  );

  if (!skills.some(({ skill }) => skill)) {
    return <ListRow>{row}</ListRow>;
  }

  return (
    <Collapsible>
      <CollapsibleTrigger className={cn(LIST_ROW_INTERACTIVE_CLASS, "items-center")}>
        {row}
        <FoldChevron />
      </CollapsibleTrigger>
      <CollapsibleContent className={ROW_FOLD_CLASS}>
        <ul className="flex flex-col gap-2.5 ps-4 pt-1 pb-4">
          {skills.map(({ skill, ...got }) => (
            <li key={skill?.id ?? ""}>
              <SkillLine {...got} className="text-muted-foreground text-sm" skill={skill} />
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** How a child is doing, for a tired parent to read or hear: the newest term, and the paper. */
export function ChildReport({
  back,
  name,
  personId,
  report,
  school,
  wordsHere,
}: {
  back: { href: string; label: string };
  name: string;
  personId: string;
  report: Report;
  /** Which school it's from. */
  school: React.ReactNode;
  /** What marks and terms are called, in the reader's language. */
  wordsHere: Words | null;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  const {
    atHome,
    paper: { languages, students, subjects: taught, words },
    scale,
    terms: [term, ...earlier],
    tests,
  } = report;

  const say = useSaid(report, term);
  const nameOf = (own: Subject["name"]) => readName({ language: locale, languages, name: own });
  const subjects = term?.subjects ?? [];
  const heard = subjects.flatMap((subject) => say(subject) ?? []);

  return (
    <PlaceChildPage
      readout={
        heard[0] && (
          <ReadAloudButton
            language={heard[0].language}
            lines={heard.map(({ words: line }) => line)}
          />
        )
      }
      back={back}
      className="gap-10"
      measure="column"
      subtitle={school}
      title={t({
        description: "The title of a family's page with how their child is doing at school.",
        message: "How {name} is doing",
        values: { name },
      })}
    >
      <MyYear
        nameOf={nameOf}
        scale={scale}
        student={students[0]}
        subjects={taught}
        words={wordsHere ?? words}
      />
      {term && (
        <PageSection>
          <TermHeading shared={report} term={term} words={wordsHere ?? words} />
          <ul className="flex flex-col gap-8 pt-2">
            {subjects.map((subject) => (
              <SubjectReport
                key={subject.id}
                name={nameOf(subject.name)}
                said={say(subject)}
                paper={report.paper}
                subject={subject}
              />
            ))}
          </ul>
        </PageSection>
      )}
      {atHome && (
        <PageSection>
          <PageSectionTitle>{t("At home")}</PageSectionTitle>
          <div
            className="flex flex-col gap-2 text-lg leading-snug wrap-anywhere"
            dir={getTextDirection(atHome.language)}
            lang={atHome.language}
          >
            <p>{atHome.do}</p>
            <p className="font-medium">{atHome.ask}</p>
          </div>
        </PageSection>
      )}
      {earlier.map((one) => (
        <TermMarks key={one.key} shared={report} term={one} words={null} />
      ))}
      {tests.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Tests")}</PageSectionTitle>
          <ListGroup>
            {tests.map((test) => (
              <TestRow key={test.assignmentId} test={test} />
            ))}
          </ListGroup>
        </PageSection>
      )}
      {term && (
        <ListGroup>
          <ListRowLink href={`/children/${personId}/report/paper`}>
            <ListRowIcon>
              <FileTextIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{words.reportCard}</ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        </ListGroup>
      )}
    </PlaceChildPage>
  );
}
