import { type ActivityHint } from "@zoonk/core/library/activities/hints/activity-hint-contract";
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
import { ToolHand } from "../_components/tool-hand";
import { type ActivityRendererProps } from "../activity-renderer";

function runnerLineTone({ canEdit, hasError }: { canEdit: boolean; hasError: boolean }) {
  if (hasError) {
    return "error";
  }

  return canEdit ? "editable" : "plain";
}

/** Over the end of the first line to change, which is where the caret goes. */
const HAND_CLASS = "end-10 top-6";

/** The program, with the lines the learner changes as fields. */
export function CodeRunnerEditor({
  code,
  errorLine,
  fields,
  focus,
  hasFields,
  isEditable,
  onEdit,
  onRun,
  showsHand,
  showsSolution,
}: {
  code: string;
  errorLine: number | null | undefined;
  fields: ActivityRendererProps<"codeRunner">["content"]["fields"];
  focus: ActivityHint["focus"];
  /** False while the program is only watched, so no line keeps a field's room. */
  hasFields: boolean;
  isEditable: boolean;
  onEdit: (line: number, value: string) => void;
  onRun: () => void;
  showsHand: boolean;
  showsSolution: boolean;
}) {
  const t = useExtracted();
  const spoken = useSpokenCode();
  const { language } = fields;
  const lines = code.split("\n");
  const highlighted = highlightCode(code, language);
  const editable = new Set(fields.editableLines);
  const [firstEditable] = fields.editableLines;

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
    <div className={cn(ACTIVITY_BOX_CLASS, "p-3")}>
      <CodeFrame
        className="**:data-[slot=code-lines]:gap-y-0.5 **:data-[slot=code-lines]:pb-0"
        field
        label={t("Code")}
        lines={lines}
      >
        {lines.map((line, index) => {
          const number = index + 1;
          const isYours = hasFields && editable.has(number);
          const canEdit = isYours && isEditable;

          return (
            <CodeLine
              className={cn(number === firstEditable && "relative")}
              highlighted={
                showsSolution ? isYours : focus?.kind === "line" && focus.index === number
              }
              field={isYours}
              indent={canEdit ? undefined : codeIndent(line)}
              key={number}
              number={number}
              spoken={canEdit ? undefined : spoken.line(line, number)}
              tone={runnerLineTone({ canEdit, hasError: errorLine === number })}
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
                  field={isYours}
                  tokens={
                    isYours ? gluedTokens(highlighted[index] ?? []) : (highlighted[index] ?? [])
                  }
                />
              )}
              {canEdit && showsHand && number === firstEditable && (
                <ToolHand className={HAND_CLASS} />
              )}
            </CodeLine>
          );
        })}
      </CodeFrame>
    </div>
  );
}
