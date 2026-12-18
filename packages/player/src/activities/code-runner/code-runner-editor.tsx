import { type ActivityHint } from "@zoonk/core/library/activities/hints/activity-hint-contract";
import { PROGRAM_LANGUAGES } from "@zoonk/core/library/activities/programs/program-languages";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  CodeFrame,
  CodeLine,
  CodeTokens,
  codeIndent,
  gluedTokens,
} from "@zoonk/learn/code/code-listing";
import { highlightCode } from "@zoonk/learn/code/highlight-code";
import { useSpokenCode } from "@zoonk/learn/code/spoken-code";
import { shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ACTIVITY_BOX_CLASS } from "../_components/activity-canvas";
import { ActivityCodeLineInput } from "../_components/activity-code";
import { type ActivityRendererProps } from "../activity-renderer";

function runnerLineTone({ canEdit, hasError }: { canEdit: boolean; hasError: boolean }) {
  if (hasError) {
    return "error";
  }

  return canEdit ? "editable" : "plain";
}

export function CodeRunnerEditor({
  errorLine,
  focus,
  ownProgram,
  fields,
  isChecked,
  isExploring,
  onEdit,
  onRun,
  program,
  showsSolution,
}: {
  focus: ActivityHint["focus"];
  ownProgram: string;
  errorLine: number | null | undefined;
  fields: ActivityRendererProps<"codeRunner">["content"]["fields"];
  isChecked: boolean;
  isExploring: boolean;
  onEdit: (line: number, value: string) => void;
  onRun: () => void;
  program: string;
  showsSolution: boolean;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const spoken = useSpokenCode();
  const { language } = fields;
  const original = ownProgram.split("\n");
  const lines = program.split("\n");
  const others = (showsSolution ? ownProgram : fields.solution).split("\n");
  const highlighted = highlightCode(program, language);
  const editable = new Set(fields.editableLines);

  const yours = new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(
    fields.editableLines.map(String),
  );

  function runOnEnter(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) {
      return;
    }

    event.preventDefault();

    if (event.repeat || event.altKey || event.shiftKey) {
      return;
    }

    onRun();
  }

  return (
    <div className={cn(ACTIVITY_BOX_CLASS, "flex flex-col gap-2 p-3")}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="text-muted-foreground font-mono text-xs wrap-anywhere">
          {fields.fileName ?? PROGRAM_LANGUAGES[language].fileName}
        </p>
        {!isExploring && (
          <p className="text-muted-foreground flex items-center gap-1 text-xs in-data-[phase=feedback]:invisible">
            {t("{count, plural, one {Edit line {lines}} other {Edit lines {lines}}}", {
              count: fields.editableLines.length,
              lines: yours,
            })}
          </p>
        )}
      </div>

      <CodeFrame
        className="**:data-[slot=code-lines]:gap-y-0.5 **:data-[slot=code-lines]:pb-0"
        field
        label={t("Code")}
        lines={lines}
      >
        {lines.map((line, index) => {
          const number = index + 1;

          const canEdit = editable.has(number) && !isChecked;
          const hasError = !showsSolution && errorLine === number;
          const other = editable.has(number) ? others[index] : undefined;

          return (
            <CodeLine
              highlighted={
                showsSolution
                  ? editable.has(number) && original[index] !== line
                  : focus?.kind === "line" && focus.index === number
              }
              field={editable.has(number)}
              indent={canEdit ? undefined : codeIndent(line)}
              key={number}
              number={number}
              room={other === undefined || other === line ? undefined : { other, shown: line }}
              spoken={canEdit ? undefined : spoken.line(line, number)}
              tone={runnerLineTone({ canEdit, hasError })}
            >
              {canEdit ? (
                <ActivityCodeLineInput
                  aria-label={t("Line {number}, yours to edit", { number: String(number) })}
                  aria-keyshortcuts={shortcutKeys("main")}
                  data-code-run-field=""
                  onChange={(value) => onEdit(number, value)}
                  onKeyDown={runOnEnter}
                  tokens={highlighted[index] ?? []}
                  value={line}
                />
              ) : (
                // A line that was a field keeps the field's rows once checked, so nothing under it moves.
                <CodeTokens
                  field={editable.has(number)}
                  tokens={
                    editable.has(number)
                      ? gluedTokens(highlighted[index] ?? [])
                      : (highlighted[index] ?? [])
                  }
                />
              )}
            </CodeLine>
          );
        })}
      </CodeFrame>
    </div>
  );
}
