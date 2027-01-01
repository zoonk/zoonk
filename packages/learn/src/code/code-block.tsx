import { cn } from "@zoonk/ui/lib/utils";
import { type CodeFence, isForField, isProgramOutput } from "@zoonk/utils/code-fence";
import { type CommandLine } from "@zoonk/utils/command-lines";
import { useExtracted } from "next-intl";
import { CODE_TEXT, CodeListing } from "./code-listing";
import { SnippetLine } from "./code-snippet";
import { listCopiedParts } from "./copied-parts";
import { CopyCode, CopyWholeCode } from "./copy-code";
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

/** What a program prints, or words to paste, such as a prompt or what goes in the `field` named over them. */
function WordsBlock({
  canCopy,
  code,
  field,
}: Pick<CodeBlockProps, "canCopy" | "code"> & { field?: string }) {
  return (
    <div className="bg-muted relative w-full min-w-0 rounded-xl py-2.5" data-slot="code-words">
      {field && (
        <p className="text-muted-foreground ps-3 pe-11 pb-1 text-sm" translate="no">
          {field}
        </p>
      )}
      <ProgramOutput className={cn("ps-3", canCopy ? "pe-11" : "pe-3")} text={code} />
      {canCopy && <CopyCode className="bg-muted absolute inset-e-1 top-1" code={code} />}
    </div>
  );
}

/** What a block's code is, and how it can be copied: all of it, the lines it marks, or neither. */
function readProgram({ canCopy, code, language, marked, title }: CodeBlockProps) {
  const commands = readCommands({ code, language, title });
  const hasGap = !commands && GAP.test(code);
  // Half a file would run as if it were all of it.
  const isCopyable = canCopy === true && !hasGap;

  return {
    commands,
    copied: canCopy && !commands ? listCopiedParts({ code, language, marked: marked ?? [] }) : [],
    // Marked lines raise the question of what the button takes.
    isCopySaid: isCopyable && !commands && Boolean(marked?.length),
    isCopyable,
    // A part of a file has other numbers there.
    isNumbered: !hasGap && !(title && STARTS_INSIDE.test(code)),
  };
}

/** A file's name, and what copies all of it. */
function CodeHeader({
  children,
  className,
  title,
}: {
  children?: React.ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <div
      className={cn(
        "font-code text-muted-foreground flex min-h-10 items-center justify-between gap-3 py-1.5 ps-3 pe-3 text-sm wrap-anywhere",
        className,
      )}
      data-slot="code-title"
      dir="ltr"
    >
      {/* A path breaks after a slash before it breaks inside a name. */}
      <span className="min-w-0" translate="no">
        {title?.replaceAll("/", "/\u200B")}
      </span>
      {children}
    </div>
  );
}

/** What someone types in a terminal, or a file under its name with the lines that matter marked. */
function ProgramBlock(props: CodeBlockProps) {
  const { canCopy, code, language, marked, output = null, title } = props;
  const t = useExtracted();
  const { commands, copied, isCopyable, isCopySaid, isNumbered } = readProgram(props);

  const label = t({
    description:
      "Name of a block of program code in a lesson or a question, read by screen readers.",
    message: "Code",
  });

  const hasHeader = Boolean(title) || isCopySaid;

  const listing = {
    code,
    label,
    language,
    marked: marked ?? [],
    numbered: isNumbered,
    variant: "panel" as const,
  };

  return (
    <div
      className="bg-muted text-foreground relative w-full min-w-0 rounded-xl"
      data-slot="code-block"
    >
      {hasHeader && (
        <CodeHeader className={cn(isCopyable && (isCopySaid ? "pe-1" : "pe-11"))} title={title}>
          {isCopySaid && <CopyWholeCode code={code} isFile={Boolean(title)} />}
        </CodeHeader>
      )}
      <div
        className={cn(
          hasHeader && "-mt-1.5",
          // The button sits over the first line's end, which keeps clear of it.
          isCopyable &&
            !hasHeader &&
            "[&_[data-slot=code-command]:first-child]:pe-8 [&_[data-slot=code-line]:first-child>div]:pe-9",
        )}
      >
        {commands && <Terminal commands={commands} label={label} output={output} />}
        {/* What can be copied is there to be used, so what it's about comes first. Paper has all of it. */}
        {!commands && canCopy && <FoldedListing {...listing} copied={copied} />}
        {!commands && !canCopy && <CodeListing {...listing} />}
      </div>
      {isCopyable && !isCopySaid && (
        <CopyCode className="bg-muted absolute inset-e-1 top-1" code={code} />
      )}
    </div>
  );
}

/**
 * A fenced block: a file under its name, with the lines that matter marked; what someone types in a
 * terminal, with what it prints; what a program prints; or words to paste.
 */
export function CodeBlock(props: CodeBlockProps) {
  const { canCopy = false, code, language, title } = props;
  const field = isForField({ language, title }) ? title : undefined;
  const isToPaste = field !== undefined || (!language && !title);

  return isToPaste || isProgramOutput({ language, title }) ? (
    <WordsBlock canCopy={canCopy && isToPaste} code={code} field={field} />
  ) : (
    <ProgramBlock {...props} />
  );
}
