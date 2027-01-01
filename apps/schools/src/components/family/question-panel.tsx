import { getGround } from "@zoonk/learn/_components/ground";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { getTextDirection } from "@zoonk/utils/text-direction";
import { ReadAloudButton } from "./read-aloud-button";
import { type ShownSchool } from "./school-line";

/** Longer words are read under a short title, and shorter ones are the question itself. */
const MOST_AS_TITLE = 110;

/** Kinds whose title only says which child it's about, so the sender's own words are what's asked. */
const ASKS_IN_ITS_WORDS = new Set(["choice", "file", "signature", "tells", "yesNo"]);

export function splitQuestion({
  kind,
  title,
  words,
}: {
  kind: string;
  title: string;
  words: string;
}): { more: string; question: string } {
  return ASKS_IN_ITS_WORDS.has(kind) && words && words.length <= MOST_AS_TITLE
    ? { more: "", question: words }
    : { more: words, question: title };
}

const GROUNDS = {
  /** Nobody has found the child: solid, with its own ink in both themes. */
  alarm: "bg-warning text-black",
  asks: getGround("learn").className,
  needed: getGround("attention").className,
} as const;

export type AskedBy = { id: string; name: string } | null;

/**
 * One thing a school asks a family, large: who asks, the question, its answers, and a button that reads all of it. The
 * same on Today, in their messages and on the page a link opens.
 */
export function QuestionPanel({
  asker,
  children,
  fetchRecording,
  from,
  ground = "asks",
  heading: Heading = "h2",
  heard,
  language,
  more,
  question,
  school,
  writtenIn = language,
}: {
  /** Who asks, in words: "Grace Lin, Ava's teacher". Left out on a page that's already under their name. */
  asker?: string;
  /** Its answers, and what else can be done about it. */
  children?: React.ReactNode;
  fetchRecording?: () => Promise<Blob | null>;
  /** Null for the school itself, whose crest is there instead. */
  from: AskedBy;
  ground?: keyof typeof GROUNDS;
  heading?: "h1" | "h2";
  /** What's read aloud after the question, such as its answers. */
  heard: readonly string[];
  /** What the title is in. */
  language: string;
  more?: string;
  question: string;
  school: Pick<ShownSchool, "color" | "crestUrl" | "name"> | undefined;
  /** What the sender's words are in, when nobody could translate them. */
  writtenIn?: string;
}) {
  const readAloud = (
    <ReadAloudButton
      fetchRecording={fetchRecording}
      language={writtenIn}
      lines={[asker ?? "", question, more ?? "", ...heard]}
    />
  );

  return (
    <section
      className={cn(
        "flex flex-col gap-6 rounded-xl px-4 py-6 max-sm:-mx-(--page-gutter) max-sm:rounded-none sm:p-8",
        GROUNDS[ground],
      )}
      data-slot="question-panel"
    >
      {asker !== undefined && (
        <div className="flex items-center gap-3">
          {from ? (
            <PersonFace isNamed person={from} size={40} />
          ) : (
            <CompanyMark
              className="size-10"
              color={school?.color}
              logo={school?.crestUrl}
              name={school?.name ?? ""}
            />
          )}
          <span className="min-w-0 flex-1 text-base leading-snug font-medium wrap-anywhere">
            {asker}
          </span>
          {readAloud}
        </div>
      )}
      <div
        className={cn("flex items-start justify-between gap-3", asker !== undefined && "contents")}
      >
        <div className="flex max-w-3xl min-w-0 flex-col gap-3">
          <Heading
            className="text-2xl leading-tight font-semibold tracking-tight text-pretty wrap-anywhere whitespace-pre-line sm:text-4xl"
            dir={getTextDirection(language)}
            lang={language}
          >
            {question}
          </Heading>
          {more && (
            <p
              className="text-lg leading-relaxed wrap-anywhere whitespace-pre-line"
              dir={getTextDirection(writtenIn)}
              lang={writtenIn}
            >
              {more}
            </p>
          )}
        </div>
        {asker === undefined && readAloud}
      </div>
      {children}
    </section>
  );
}
