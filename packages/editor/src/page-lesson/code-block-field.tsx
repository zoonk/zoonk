"use client";

import { type CodeBlock, MOST_CODE } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { CODE_EDITOR_TEXT } from "@zoonk/learn/code/code-listing";
import { ActivityCodeEditor } from "@zoonk/player/activities/_components/activity-code";
import { Button } from "@zoonk/ui/components/button";
import { FieldError } from "@zoonk/ui/components/field";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef } from "react";
import { markLine, moveMarks } from "./code-marks";
import { languageOf, readPastedCode } from "./paste-code";
import { TableField } from "./table-field";
import { TheirWords, type Theirs } from "./their-words";

type FileBlock = Extract<CodeBlock, { type: "file" }>;
type TerminalBlock = Extract<CodeBlock, { type: "terminal" }>;

/** The panel readers get, so what someone types is already the screen. */
const PANEL_CLASS =
  "bg-muted has-aria-invalid:border-destructive focus-within:border-ring focus-within:ring-ring/50 relative rounded-xl border border-transparent focus-within:ring-[3px]";

const PANEL_SURFACE: CSSPropertiesWithVariables = { "--code-surface": "var(--muted)" };

const FIELD_CLASS =
  "placeholder:text-muted-foreground field-sizing-content w-full min-w-0 resize-none bg-transparent outline-none pointer-coarse:text-base";

const MAX_FILE_NAME = 200;
const RESULT_ROWS = 4;
const PROMPT = "$";

/** Code, as a phone's keyboard would otherwise rewrite it. */
const AS_TYPED = {
  autoCapitalize: "off",
  autoComplete: "off",
  autoCorrect: "off",
  spellCheck: false,
} as const;

type BlockProps<Block extends CodeBlock> = {
  block: Block;
  onChange: (change: Partial<Block>) => void;
  /** Pasted code that says what it is takes this one's place. */
  onPaste: (blocks: CodeBlock[]) => void;
  problem?: string;
  theirsAt: (...path: string[]) => Theirs;
};

function usePasted(isEmpty: boolean, onPaste: (blocks: CodeBlock[]) => void) {
  return (event: React.ClipboardEvent) => {
    const blocks = isEmpty ? readPastedCode(event.clipboardData.getData("text/plain")) : null;

    if (blocks) {
      event.preventDefault();
      onPaste(blocks);
    }
  };
}

function FileField({
  block: { code, language, marked, name },
  onChange,
  onPaste,
  problem,
  theirsAt,
}: BlockProps<FileBlock>) {
  const t = useExtracted();
  const last = useRef<number | null>(null);
  const label = t({ description: "A block of program code in a lesson.", message: "Code" });

  const edit = (next: string) =>
    onChange({ code: next, marked: moveMarks(marked, { after: next, before: code }) });

  return (
    <>
      <input
        {...AS_TYPED}
        aria-label={t({
          description: "[noun] The name of a file of program code.",
          message: "File",
        })}
        className={cn(FIELD_CLASS, "font-code text-muted-foreground min-h-10 ps-3 pe-12 text-sm")}
        dir="ltr"
        maxLength={MAX_FILE_NAME}
        onChange={({ target: { value } }) =>
          onChange({ language: languageOf(value) || language, name: value })
        }
        placeholder="src/send-invoice.ts"
        value={name}
      />
      <ActivityCodeEditor
        aria-invalid={problem ? true : undefined}
        aria-label={label}
        className="-mt-2 rounded-none border-0 bg-transparent focus-within:ring-0"
        label={label}
        language={language}
        marked={marked}
        maxLength={MOST_CODE}
        onChange={edit}
        onMark={
          code === ""
            ? undefined
            : (line, isRange) => {
                onChange({
                  marked: markLine(marked, { line, since: isRange ? last.current : null }),
                });

                last.current = line;
              }
        }
        onPaste={usePasted(code === "", onPaste)}
        placeholder={t({
          description: "In an empty block of program code. They copy it from their own project.",
          message: "Paste your code",
        })}
        value={code}
      />
      <TheirWords onTake={edit} theirs={theirsAt("code")} />
    </>
  );
}

function TerminalField({
  block: { commands, output },
  isResult,
  onChange,
  onPaste,
  problem,
  theirsAt,
}: BlockProps<TerminalBlock> & {
  /** Shows only what comes out, since nobody can run it yet. */
  isResult: boolean;
}) {
  const t = useExtracted();
  const pasted = usePasted(commands === "" && output === "", onPaste);

  return (
    <div className={cn(CODE_EDITOR_TEXT, "flex flex-col gap-2 py-2.5 ps-3 pe-12")} dir="ltr">
      {(!isResult || commands !== "") && (
        <div className="flex gap-[1ch]">
          <span aria-hidden="true" className="text-muted-foreground select-none">
            {PROMPT}
          </span>
          <textarea
            {...AS_TYPED}
            aria-invalid={problem ? true : undefined}
            aria-label={t({
              description: "What someone types in a command line, in a lesson.",
              message: "What they type",
            })}
            className={FIELD_CLASS}
            maxLength={MOST_CODE}
            onChange={(event) => onChange({ commands: event.target.value })}
            onPaste={pasted}
            placeholder="npm run send"
            rows={1}
            value={commands}
          />
        </div>
      )}
      <textarea
        {...AS_TYPED}
        aria-invalid={problem ? true : undefined}
        aria-label={t({
          description: "What a command line shows after a command, in a lesson.",
          message: "What it prints",
        })}
        className={cn(FIELD_CLASS, "text-muted-foreground")}
        maxLength={MOST_CODE}
        onChange={(event) => onChange({ output: event.target.value })}
        onPaste={pasted}
        placeholder={t({
          description: "In the empty place for what a command line shows after a command.",
          message: "Paste what it prints",
        })}
        rows={isResult ? RESULT_ROWS : 1}
        value={output}
      />
      <TheirWords onTake={(words) => onChange({ commands: words })} theirs={theirsAt("commands")} />
      <TheirWords onTake={(words) => onChange({ output: words })} theirs={theirsAt("output")} />
    </div>
  );
}

export function CodeBlockField({
  block,
  isResult,
  language,
  onChange,
  onRemove,
  ...props
}: Omit<BlockProps<CodeBlock>, "onChange"> & {
  isResult: boolean;
  /** What a table's words are in. Code has none. */
  language: string;
  onChange: (block: CodeBlock) => void;
  onRemove?: () => void;
}) {
  const t = useExtracted();
  const { problem } = props;

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className={PANEL_CLASS} style={PANEL_SURFACE}>
        {block.type === "file" && (
          <FileField
            {...props}
            block={block}
            onChange={(change) => onChange({ ...block, ...change })}
          />
        )}
        {block.type === "table" && (
          <TableField
            {...props}
            block={block}
            language={language}
            onChange={(change) => onChange({ ...block, ...change })}
          />
        )}
        {block.type === "terminal" && (
          <TerminalField
            {...props}
            block={block}
            isResult={isResult}
            onChange={(change) => onChange({ ...block, ...change })}
          />
        )}
        {onRemove && (
          <Button
            aria-label={t("Take this one out")}
            className="text-muted-foreground absolute inset-e-1 top-1 z-30"
            onClick={onRemove}
            size="icon-sm"
            variant="ghost"
          >
            <XIcon aria-hidden="true" />
          </Button>
        )}
      </div>
      {problem && <FieldError>{problem}</FieldError>}
    </div>
  );
}
