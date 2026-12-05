import { AdminSection } from "@/components/admin-section";
import { type DisputedRecording } from "@/data/disputed-recordings/get-disputed-recording";
import { formatDateTime } from "@/lib/format";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PencilIcon } from "lucide-react";
import Link from "next/link";
import { RECORDING_LABELS, segmentSentence, wordKey } from "../_utils/recording-labels";

type WordMarks = { flagged: ReadonlySet<string>; unscored: ReadonlySet<string> };

/**
 * The sentence with its marked words drawn in place: one a listener wouldn't understand in the
 * failed color and underlined, one left out of the score faint and struck.
 */
function MarkedSentence({
  language,
  marks,
  text,
}: {
  language: string;
  marks: WordMarks;
  text: string;
}) {
  return (
    <p className="text-lg leading-relaxed text-pretty" lang={language}>
      {segmentSentence({ language, text }).map(({ index, isWordLike, segment }) => {
        const key = wordKey(segment);

        if (isWordLike && marks.flagged.has(key)) {
          return (
            <span
              className="text-destructive-text decoration-destructive font-medium underline decoration-2 underline-offset-4"
              key={index}
            >
              {segment}
            </span>
          );
        }

        if (isWordLike && marks.unscored.has(key)) {
          return (
            <span className="text-faint line-through" key={index}>
              {segment}
            </span>
          );
        }

        return <span key={index}>{segment}</span>;
      })}
    </p>
  );
}

function wordList(words: string[]): string {
  return words.map((word) => `“${word}”`).join(", ");
}

/** The marks in words too, so the row reads without its colors. */
function MarksInWords({
  flagged,
  flaggedAs,
  unscored,
}: {
  flagged: string[];
  flaggedAs: string;
  unscored: string[];
}) {
  const parts = [
    flagged.length > 0 ? `${flaggedAs} ${wordList(flagged)}` : null,
    unscored.length > 0 ? `Left out ${wordList(unscored)}` : null,
  ].filter(Boolean);

  return parts.length > 0 ? (
    <p className="text-muted-foreground text-sm">{parts.join(" · ")}</p>
  ) : null;
}

function VerdictRow({
  children,
  title,
  who,
}: {
  children: React.ReactNode;
  title: string;
  who: string;
}) {
  return (
    <div className="grid gap-2 py-4 first:pt-0 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-6">
      <div className="flex flex-col">
        <span className="text-muted-foreground text-sm">{who}</span>
        <span className="font-medium">{title}</span>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">{children}</div>
    </div>
  );
}

/**
 * Shown only once the listener saved their own label, so the grader's verdict never steers it: the
 * label and the grader's marks on the same sentence, one above the other, then what it heard.
 */
export function RecordingVerdicts({ take }: { take: DisputedRecording }) {
  const { grader, labeled } = take;

  if (!labeled) {
    return null;
  }

  const graderFlagged = grader.words
    .filter((word) => word.status !== "correct")
    .map((word) => word.text);

  return (
    <AdminSection
      action={
        <Link
          className={buttonVariants({ size: "sm", variant: "outline" })}
          href={`/feedback/recordings/${take.id}?change=1`}
          prefetch
        >
          <PencilIcon aria-hidden="true" />
          Change label
        </Link>
      }
      description={[
        `Labeled ${formatDateTime(labeled.labeledAt)}`,
        labeled.labeledBy ? `by ${labeled.labeledBy.name}` : null,
      ]
        .filter(Boolean)
        .join(" ")}
      title="Label and grader"
    >
      <div className="divide-y">
        <VerdictRow title={RECORDING_LABELS[labeled.label]} who="Label">
          {labeled.label === "unusable" ? (
            <p className="text-muted-foreground">Left out of the eval.</p>
          ) : (
            <>
              <MarkedSentence
                language={take.language}
                marks={{
                  flagged: new Set(labeled.flaggedWords.map((word) => wordKey(word))),
                  unscored: new Set(labeled.unscoredWords.map((word) => wordKey(word))),
                }}
                text={take.sentence}
              />
              <MarksInWords
                flagged={labeled.flaggedWords}
                flaggedAs="Wouldn't understand"
                unscored={labeled.unscoredWords}
              />
            </>
          )}
        </VerdictRow>

        <VerdictRow title="Marked it wrong" who="Grader">
          <MarkedSentence
            language={take.language}
            marks={{
              flagged: new Set(graderFlagged.map((word) => wordKey(word))),
              unscored: new Set(),
            }}
            text={take.sentence}
          />
          <MarksInWords flagged={graderFlagged} flaggedAs="Marked wrong" unscored={[]} />
          <p className={cn("text-sm", !grader.transcript && "text-muted-foreground")}>
            {grader.transcript ? (
              <>
                <span className="text-muted-foreground">Heard </span>
                <span lang={take.language}>“{grader.transcript}”</span>
              </>
            ) : (
              "Heard nothing"
            )}
          </p>
        </VerdictRow>
      </div>
    </AdminSection>
  );
}
