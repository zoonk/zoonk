import { cn } from "@zoonk/ui/lib/utils";
import { type CodeFence, isProgramOutput } from "@zoonk/utils/code-fence";
import { type CommandLine } from "@zoonk/utils/command-lines";
import { useExtracted } from "next-intl";
import { CODE_TEXT, CodeListing } from "./code-listing";
import { SnippetLine } from "./code-snippet";
import { CopyCode } from "./copy-code";
import { FoldedListing } from "./folded-listing";
import { highlightCode } from "./highlight-code";
import { ProgramOutput } from "./program-output";
import { readCommands } from "./read-commands";

/** Lines left out of a file. */
const GAP = /^\s*(?:⋯|…|\.{3})\s*$/mu;

const STARTS_INSIDE = /^\s/u;

const LINE_CLASS = "ps-3 pe-3 font-normal not-italic";

/** What someone types, after the `$` a terminal puts there, over what it prints. */
function Terminal({
  commands,
  label,
  output,
}: {
  commands: readonly CommandLine[];
  label: string;
  output: string | null;
}) {
  const lines = highlightCode(commands.map(({ text }) => text).join("\n"), "bash");

  return (
    <div
      aria-label={label}
      className={cn(CODE_TEXT, LINE_CLASS, "py-2")}
      data-slot="code-terminal"
      dir="ltr"
      role="group"
      translate="no"
    >
      {commands.map(({ isStart, text }, index) => {
        const key = `${index}:${text}`;

        return (
          <SnippetLine
            before={
              <span aria-hidden="true" className="text-muted-foreground select-none">
                {isStart ? "$ " : "  "}
              </span>
            }
            data-slot="code-command"
            key={key}
            tokens={lines[index] ?? []}
          />
        );
      })}
      {output !== null && (
        <ProgramOutput
          className="text-muted-foreground mt-2 text-[length:inherit]/[inherit]"
          text={output}
        />
      )}
    </div>
  );
}

type CodeBlockProps = Pick<CodeFence, "code" | "language" | "marked" | "title"> & {
  canCopy?: boolean;
  /** What the terminal prints after these commands. */
  output?: string | null;
};

/** What a program prints, or words to paste, such as a prompt, which have a button to copy them. */
function WordsBlock({ canCopy, code }: Pick<CodeBlockProps, "canCopy" | "code">) {
  return (
    <div className="bg-muted relative w-full min-w-0 rounded-xl py-2.5" data-slot="code-words">
      <ProgramOutput className={cn("ps-3", canCopy ? "pe-11" : "pe-3")} text={code} />
      {canCopy && <CopyCode className="bg-muted absolute inset-e-1 top-1" code={code} />}
    </div>
  );
}

/**
 * A fenced block: a file under its name, with the lines that matter marked; what someone types in a
 * terminal, with what it prints; what a program prints; or words to paste.
 */
export function CodeBlock({
  canCopy = false,
  code,
  language,
  marked,
  output = null,
  title,
}: CodeBlockProps) {
  const t = useExtracted();
  const isToPaste = !language && !title;

  if (isToPaste || isProgramOutput({ language, title })) {
    return <WordsBlock canCopy={canCopy && isToPaste} code={code} />;
  }

  const label = t({
    description:
      "Name of a block of program code in a lesson or a question, read by screen readers.",
    message: "Code",
  });

  const commands = readCommands({ code, language, title });
  const hasGap = !commands && GAP.test(code);
  // Half a file would run as if it were all of it.
  const isCopyable = canCopy && !hasGap;
  // What can be copied is there to be used, so what it's about comes first. Paper has all of it.
  const Listing = canCopy ? FoldedListing : CodeListing;

  return (
    <div
      className="bg-muted text-foreground relative w-full min-w-0 rounded-xl"
      data-slot="code-block"
    >
      {title && (
        <div
          className={cn(
            "font-code text-muted-foreground flex min-h-10 items-center ps-3 text-sm wrap-anywhere",
            isCopyable ? "pe-11" : "pe-3",
          )}
          data-slot="code-title"
          dir="ltr"
          translate="no"
        >
          {title}
        </div>
      )}
      <div
        className={cn(
          title && "-mt-1.5",
          // The button sits over the first line's end, which keeps clear of it.
          isCopyable &&
            !title &&
            "[&_[data-slot=code-command]:first-child]:pe-8 [&_[data-slot=code-line]:first-child>div]:pe-9",
        )}
      >
        {commands ? (
          <Terminal commands={commands} label={label} output={output} />
        ) : (
          <Listing
            code={code}
            label={label}
            language={language}
            marked={marked ?? []}
            // A part of a file has other numbers there.
            numbered={!hasGap && !(title && STARTS_INSIDE.test(code))}
            variant="panel"
          />
        )}
      </div>
      {isCopyable && <CopyCode className="bg-muted absolute inset-e-1 top-1" code={code} />}
    </div>
  );
}
