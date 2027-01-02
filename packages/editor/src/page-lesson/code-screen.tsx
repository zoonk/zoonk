"use client";

import { type CodeBlock, type ScreenOf } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";
import { Button } from "@zoonk/ui/components/button";
import { FieldError } from "@zoonk/ui/components/field";
import { CodeXmlIcon, PlusIcon, SquareTerminalIcon, Table2Icon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { CodeBlockField } from "./code-block-field";
import { LineField, type LineProps } from "./line-field";
import { newFile, newFix, newTable, newTerminal } from "./new-screen";
import { ShortField } from "./short-field";
import { type Theirs } from "./their-words";
import { type Tell } from "./use-problems";

type CodeScreenOf = ScreenOf<"code">;
type Change = Partial<Pick<CodeScreenOf, "blocks" | "fixes" | "text" | "why">>;

function Fixes({
  fixes,
  language,
  onChange,
  tell,
}: {
  fixes: CodeScreenOf["fixes"];
  language: string;
  onChange: (fixes: CodeScreenOf["fixes"]) => void;
  tell: Tell;
}) {
  const t = useExtracted();

  const says = t({
    description:
      "Over what people may see when a step goes wrong, such as an error. Beside it is what to do then.",
    message: "You see",
  });

  const fix = t({
    description: "Over what to do when a command line shows something that went wrong.",
    message: "Do this",
  });

  const edit = (id: string, change: Partial<CodeScreenOf["fixes"][number]>) =>
    onChange(fixes.map((row) => (row.id === id ? { ...row, ...change } : row)));

  return (
    <div className="flex flex-col gap-2">
      <div
        aria-hidden="true"
        className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2 pe-10 text-sm font-medium"
      >
        <span>{says}</span>
        <span>{fix}</span>
      </div>
      {fixes.map((row) => {
        const problem = tell(`fixes.${row.id}.says`) ?? tell(`fixes.${row.id}.fix`);

        return (
          <div className="flex flex-col gap-1.5" key={row.id}>
            <div className="flex items-start">
              <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2">
                <ShortField
                  isWrong={Boolean(tell(`fixes.${row.id}.says`))}
                  label={says}
                  language={language}
                  onChange={(words) => edit(row.id, { says: words })}
                  placeholder={t({
                    description:
                      "Example of what a command line shows when an invoicing product refuses a key.",
                    message: "Wrong key",
                  })}
                  value={row.says}
                />
                <ShortField
                  isWrong={Boolean(tell(`fixes.${row.id}.fix`))}
                  label={fix}
                  language={language}
                  onChange={(words) => edit(row.id, { fix: words })}
                  placeholder={t({
                    description:
                      "Example of what to do when an invoicing product says the key is wrong.",
                    message: "Copy it again, whole",
                  })}
                  value={row.fix}
                />
              </div>
              <Button
                aria-label={t("Take this one out")}
                edge="end"
                onClick={() => onChange(fixes.filter(({ id }) => id !== row.id))}
                size="icon-lg"
                variant="ghost"
              >
                <XIcon aria-hidden="true" />
              </Button>
            </div>
            {problem && <FieldError>{problem}</FieldError>}
          </div>
        );
      })}
      {tell("fixes") && <FieldError>{tell("fixes")}</FieldError>}
    </div>
  );
}

function AddPart({
  canGoWrong,
  onBlock,
  onFix,
}: {
  canGoWrong: boolean;
  onBlock: (block: CodeBlock) => void;
  onFix: () => void;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        icon={<CodeXmlIcon aria-hidden="true" />}
        onClick={() => onBlock(newFile())}
        variant="outline"
      >
        {t({ description: "[noun] Adds a file of program code to a screen.", message: "File" })}
      </Button>
      <Button
        icon={<SquareTerminalIcon aria-hidden="true" />}
        onClick={() => onBlock(newTerminal())}
        variant="outline"
      >
        {t({
          description:
            "Adds a screen to a lesson with what someone types in a command line and what it prints.",
          message: "Terminal",
        })}
      </Button>
      <Button
        icon={<Table2Icon aria-hidden="true" />}
        onClick={() => onBlock(newTable())}
        variant="outline"
      >
        {t({
          description: "Adds a table to a lesson, for something people look up or compare.",
          message: "Table",
        })}
      </Button>
      {canGoWrong && (
        <Button icon={<PlusIcon aria-hidden="true" />} onClick={onFix} variant="outline">
          {t({
            description:
              "[command] Adds a row under a command: what it may say when something goes wrong, and what to do then.",
            id: "commandGoesWrong",
            message: "If it goes wrong",
          })}
        </Button>
      )}
    </div>
  );
}

export function CodeScreen({
  isFirst,
  language,
  line,
  onChange,
  screen: { blocks, fixes, text, why },
  tell,
  theirsAt,
}: {
  isFirst: boolean;
  language: string;
  line: LineProps;
  onChange: (change: Change) => void;
  screen: CodeScreenOf;
  tell: Tell;
  theirsAt: (...path: string[]) => Theirs;
}) {
  const t = useExtracted();

  const replace = (id: string, next: readonly CodeBlock[]) =>
    onChange({ blocks: blocks.flatMap((block) => (block.id === id ? next : [block])) });

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,5fr)] lg:items-start lg:gap-10">
      <LineField
        {...line}
        example={
          isFirst
            ? t({
                description:
                  "Example of the line over what a program prints, first in a lesson on sending invoices with code.",
                message: "In five minutes your own code sends this.",
              })
            : t({
                description: "Example of the line over a piece of code that sends an invoice.",
                message: "Say who pays. The rest is filled in for you.",
              })
        }
        label={
          isFirst
            ? t({
                description:
                  "Asks what the first picture of a how-to lesson shows: the finished thing people will have.",
                message: "What will they have at the end?",
              })
            : t({
                description: "Asks for the one line over a piece of program code in a lesson.",
                message: "What should they notice?",
              })
        }
        language={language}
        onChange={(words) => onChange({ text: words })}
        problem={tell("text")}
        value={text}
      />
      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex flex-col gap-3">
          {blocks.map((block, index) => (
            <CodeBlockField
              block={block}
              isResult={isFirst}
              key={block.id}
              language={language}
              onChange={(next) => replace(block.id, [next])}
              onPaste={(pasted) => replace(block.id, pasted)}
              onRemove={blocks.length > 1 ? () => replace(block.id, []) : undefined}
              problem={tell(`blocks.${block.id}`)}
              theirsAt={(...path) => theirsAt("blocks", String(index), ...path)}
            />
          ))}
          {tell("blocks") && <FieldError>{tell("blocks")}</FieldError>}
        </div>
        {fixes.length > 0 && (
          <Fixes
            fixes={fixes}
            language={language}
            onChange={(next) => onChange({ fixes: next })}
            tell={tell}
          />
        )}
        {!isFirst && (
          <AddPart
            canGoWrong={
              blocks.some(({ type }) => type === "terminal") &&
              fixes.length < PAGE_LESSON_LIMITS.fixes
            }
            onBlock={(block) => onChange({ blocks: [...blocks, block] })}
            onFix={() => onChange({ fixes: [...fixes, newFix()] })}
          />
        )}
        {(!isFirst || why !== "") && (
          <LineField
            example={t({
              description: "Example of why a piece of code that sends an invoice is the way it is.",
              message: "Sent twice, it’s still one invoice.",
            })}
            label={t({
              description: "Asks for one line under a piece of program code. It can stay empty.",
              message: "Why is it so?",
            })}
            language={language}
            limit={PAGE_LESSON_LIMITS.why}
            onChange={(words) => onChange({ why: words })}
            onEnter={line.onEnter}
            problem={tell("why")}
            theirs={theirsAt("why")}
            value={why}
          />
        )}
      </div>
    </div>
  );
}
