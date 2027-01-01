import {
  type ExamPage,
  type ExamPageJob,
  type ExamPageSubject,
} from "@zoonk/core/exams/page/exam-page-contract";
import { Field, Headline } from "@zoonk/ui/components/poster-field";
import { keepDashes } from "@zoonk/utils/spaced-marks";
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { COURSE_OUTLINE_ID } from "./course-outline";
import { ExamFacts } from "./exam-facts";
import { OutlineMore } from "./outline-more";

type Part = ExamPage["parts"][number];
type Choice = Part["choices"][number];

/** A choice longer than this shows its first options and folds the rest behind a button. */
const LONG_CHOICE = 8;
const FIRST_OPTIONS = 5;

async function QuestionCount({ count }: { count: number | null }) {
  const t = await getExtracted("marketing");

  return (
    count && (
      <span className="st-chapter-count">
        {t({
          description: "[assessment-count] How many questions a part or subject has on the exam.",
          message: "{count, plural, one {# question} other {# questions}}",
          values: { count },
        })}
      </span>
    )
  );
}

/** A subject of the exam, which opens to what the notice says it covers. */
async function SubjectRow({ subject }: { subject: ExamPageSubject }) {
  const t = await getExtracted("marketing");

  const name = (
    <span className="st-topic-name">
      <b>{subject.name}</b>
      {subject.onlyFor.length > 0 && (
        <span>
          {t({
            description:
              "Under an exam subject that only the candidates for some jobs or specialties sit. {options} lists them.",
            message: "Only for {options}",
            values: { options: subject.onlyFor.join(", ") },
          })}
        </span>
      )}
    </span>
  );

  if (subject.topics.length === 0) {
    return (
      <div className="st-topic">
        {name}
        <QuestionCount count={subject.questions} />
      </div>
    );
  }

  return (
    <details className="st-topic-fold">
      <summary className="st-topic">
        {name}
        <QuestionCount count={subject.questions} />
        <ChevronDownIcon aria-hidden="true" />
      </summary>
      <ul>
        {subject.topics.map((topic) => (
          <li key={topic}>{topic}</li>
        ))}
      </ul>
    </details>
  );
}

/** How many of the options a candidate takes; nothing when no one number is right for all of them. */
async function ChoiceCount({ choice: { fewest, take } }: { choice: Choice }) {
  const t = await getExtracted("marketing");

  if (!take) {
    return null;
  }

  return (
    <span>
      {fewest < take
        ? t("Pick up to {count, number}", { count: take })
        : t("Pick {count, number}", { count: take })}
    </span>
  );
}

/** An option's count shows only where it isn't the whole part's, which the part already says. */
async function ChoiceBlock({
  choice,
  partQuestions,
}: {
  choice: Choice;
  partQuestions: number | null;
}) {
  const t = await getExtracted("marketing");

  const rows = choice.options.map((option) => (
    <SubjectRow
      key={option.name}
      subject={option.questions === partQuestions ? { ...option, questions: null } : option}
    />
  ));

  return (
    <div className="st-options">
      <p className="st-options-name">
        <b>{choice.name}</b>
        <ChoiceCount choice={choice} />
      </p>

      {rows.length > LONG_CHOICE ? (
        <OutlineMore
          first={rows.slice(0, FIRST_OPTIONS)}
          label={t("{count, plural, one {Show # more} other {Show # more}}", {
            count: rows.length - FIRST_OPTIONS,
          })}
        >
          {rows.slice(FIRST_OPTIONS)}
        </OutlineMore>
      ) : (
        rows
      )}
    </div>
  );
}

async function SyllabusPart({ part }: { part: Part }) {
  const t = await getExtracted("marketing");

  return (
    <div>
      {(part.name ?? part.questions) && (
        <p className="st-outline-group">
          {part.name && <b>{part.name}</b>}
          {part.questions && (
            <span>
              {t("{count, plural, one {# question} other {# questions}}", {
                count: part.questions,
              })}
            </span>
          )}
        </p>
      )}
      {part.subjects.map((subject) => (
        <SubjectRow key={`${subject.name}-${subject.onlyFor.join("-")}`} subject={subject} />
      ))}
      {part.choices.map((choice) => (
        <ChoiceBlock choice={choice} key={choice.name} partQuestions={part.questions} />
      ))}
    </div>
  );
}

async function OfficialGuide({ url }: { url: string }) {
  const t = await getExtracted("marketing");

  return (
    <a className="st-more st-whole-more" href={url} rel="nofollow noreferrer" target="_blank">
      {t({
        description:
          "Link to the official document that announces an exam and says what's on it (in Brazil, the “edital”). Use the word candidates use for it.",
        message: "Official guide",
      })}
      <ChevronRightIcon aria-hidden="true" />
    </a>
  );
}

function SyllabusParts({ parts }: { parts: Part[] }) {
  return parts.map((part) => (
    <SyllabusPart key={part.name ?? part.subjects[0]?.name ?? part.choices[0]?.name} part={part} />
  ));
}

/** One of the exam's jobs, phases or papers, which opens to what it asks and what only its notice says. */
function SyllabusJob({ exam, job }: { exam: ExamPage; job: ExamPageJob }) {
  return (
    <details className="st-job" open={exam.jobs.length === 1}>
      <summary>
        <h3>{keepDashes(job.name)}</h3>
        <QuestionCount count={job.questions} />
        <ChevronDownIcon aria-hidden="true" />
      </summary>

      <div>
        <ExamFacts
          exam={{
            ...job,
            board: exam.board ? null : job.board,
            examDate: exam.examDate ? null : job.examDate,
            lastYear: exam.lastYear ? null : job.lastYear,
            pay: exam.pay ? null : job.pay,
          }}
        />
        <SyllabusParts parts={job.parts} />
        {!exam.noticeUrl && job.noticeUrl && <OfficialGuide url={job.noticeUrl} />}
      </div>
    </details>
  );
}

/** What's on the test, as its official notice splits it, every topic in the page's HTML for search. */
export async function ExamSyllabus({
  description,
  exam,
}: {
  description: string | null;
  exam: ExamPage;
}) {
  const t = await getExtracted("marketing");

  if (exam.parts.length === 0) {
    return null;
  }

  return (
    <Field aria-labelledby="outline-title" id={COURSE_OUTLINE_ID} tone="paper">
      <div className="st-wrap st-room st-whole">
        <div className="st-whole-words">
          <Headline id="outline-title" size="small">
            {t("What’s on the exam")}
          </Headline>
          {exam.noticeUrl && <OfficialGuide url={exam.noticeUrl} />}
        </div>

        <div>
          {description && <p className="st-lead st-whole-lead">{description}</p>}
          <div className="st-outline">
            {exam.jobs.length > 0 ? (
              exam.jobs.map((job) => <SyllabusJob exam={exam} job={job} key={job.name} />)
            ) : (
              <SyllabusParts parts={exam.parts} />
            )}
          </div>
        </div>
      </div>
    </Field>
  );
}
