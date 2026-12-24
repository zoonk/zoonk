import { CodeFrame, CodeLine, CodeTokens, codeIndent } from "@zoonk/learn/code/code-listing";
import { highlightCode } from "@zoonk/learn/code/highlight-code";
import { cn } from "@zoonk/ui/lib/utils";
import { type BlockOf } from "./guide-block";

type Code = BlockOf<"code">;
type Line = Code["lines"][number];

function Tokens({ language, text }: { language: string; text: string }) {
  return <CodeTokens tokens={highlightCode(text, language)[0] ?? []} />;
}

/** The space the learner's part goes in, which grows with what's put there. */
function Gap({
  isWrong,
  language,
  text,
}: {
  isWrong: boolean;
  language: string;
  text: string | null;
}) {
  return (
    <span
      className={cn(
        "inline-block border-b-2 text-center indent-0",
        isWrong ? "border-destructive" : "border-viz-accent",
        text === null ? "min-w-16" : "rounded-t-sm px-0.5",
        text !== null && (isWrong ? "bg-destructive/9" : "bg-viz-accent-soft"),
      )}
      data-slot="guide-gap"
    >
      {text === null ? " " : <Tokens language={language} text={text} />}
    </span>
  );
}

function LineText({ language, line }: { language: string; line: Line }) {
  const { gap, text } = line;

  return gap ? (
    <>
      <Tokens language={language} text={text.slice(0, gap.at)} />
      <Gap isWrong={line.state === "wrong"} language={language} text={gap.text} />
      <Tokens language={language} text={text.slice(gap.at)} />
    </>
  ) : (
    <Tokens language={language} text={text} />
  );
}

/** A pattern or a formula is one line with nothing to count, so it's set larger and has no number. */
function OneLine({ language, line }: { language: string; line: Line }) {
  return (
    <p
      className="font-mono text-lg wrap-anywhere whitespace-pre-wrap tab-4"
      dir="ltr"
      translate="no"
    >
      <LineText language={language} line={line} />
    </p>
  );
}

function Program({ label, language, lines }: Pick<Code, "label" | "language" | "lines">) {
  return (
    <CodeFrame
      className="lg:text-reading text-sm leading-7"
      label={label ?? language}
      lines={lines.map((line) => line.text)}
    >
      {lines.map((line, index) => (
        <CodeLine
          className={cn(line.state === "dim" && "opacity-55")}
          indent={codeIndent(line.text)}
          // oxlint-disable-next-line react/no-array-index-key -- Two lines can read the same; a line's place is its identity.
          key={index}
          number={index + 1}
          tone={line.state === "now" ? "editable" : "plain"}
        >
          <LineText language={language} line={line} />
        </CodeLine>
      ))}
    </CodeFrame>
  );
}

/** What each name holds now, under the program that sets it. */
function Values({ values }: Pick<Code, "values">) {
  return (
    <dl className="mt-2 flex flex-wrap gap-2 text-sm">
      {values.map(({ name, state, value }) => (
        <div
          className={cn(
            "flex items-baseline gap-1.5 rounded-md px-2 py-1",
            state === "now" ? "bg-viz-accent-soft text-viz-accent-text" : "bg-muted",
          )}
          key={name}
        >
          <dt className="font-mono">{name}</dt>
          <dd className="font-semibold">{value ?? "…"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function CodeBlock({ block }: { block: Code }) {
  const { label, language, lines, values } = block;
  const [first, ...others] = lines;

  return (
    <div
      className="ring-border bg-background w-full rounded-xl px-3.5 pt-2.5 pb-3 ring-1 ring-inset"
      data-slot="guide-code"
    >
      {label && <p className="text-muted-foreground mb-1 text-xs font-medium">{label}</p>}
      {first && others.length === 0 ? (
        <OneLine language={language} line={first} />
      ) : (
        <Program label={label} language={language} lines={lines} />
      )}
      {values.length > 0 && <Values values={values} />}
    </div>
  );
}
