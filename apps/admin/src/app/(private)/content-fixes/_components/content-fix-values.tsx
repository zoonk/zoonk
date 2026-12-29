import { AdminJson } from "@/components/admin-json";
import { StateMark } from "@/components/state-mark";
import { toWords } from "@/lib/format";
import { type StoredChange } from "@zoonk/core/content-fixes/contract";
import {
  type ContentValueChange,
  listContentValueChanges,
} from "@zoonk/core/content-fixes/screen-content-rules";
import { ChangedSides, type ChangedValue } from "@zoonk/review/changed-sides";
import { ADDED_MARK, REMOVED_MARK } from "@zoonk/review/marked-words";
import { isJsonObject } from "@zoonk/utils/json";

export type Side = "after" | "before";

export const SIDES: Record<Side, { label: string; mark: string }> = {
  after: { label: "After", mark: ADDED_MARK },
  before: { label: "Before", mark: REMOVED_MARK },
};

export type Names = ReadonlyMap<string, string>;

export const NO_NAMES: Names = new Map();

function toText(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

function isTextOrMissing(value: unknown): boolean {
  return value === undefined || typeof value === "string";
}

/** An id reads as its row's name, and text is compared word by word; anything else shows whole. */
function toChangedValue({
  isText,
  names,
  value,
}: {
  isText: boolean;
  names: Names;
  value: unknown;
}): ChangedValue {
  const name = typeof value === "string" ? names.get(value) : undefined;

  return {
    isCode: !isText && !name,
    isWhole: !isText || Boolean(name),
    text: value === undefined ? null : (name ?? toText(value)),
  };
}

type ShownChange = ContentValueChange & { about: string | null };

const FIELD_LABELS: Partial<Record<string, string>> = { setTitle: "Stage name" };

/** Where a value sits in a screen, in words: `content.options.2.reason` reads "Options › 3 › Reason". */
function pathInWords(path: string): string {
  const keys = path.split(".");
  const inside = keys.length > 1 && keys[0] === "content" ? keys.slice(1) : keys;

  return inside
    .map((key) => (/^\d+$/u.test(key) ? String(Number(key) + 1) : toWords(key)))
    .join(" › ");
}

export function ValueChange({
  about = null,
  after,
  before,
  isAnswerKey = false,
  label,
  names,
}: {
  about?: string | null;
  after: unknown;
  before: unknown;
  isAnswerKey?: boolean;
  label: string;
  names: Names;
}) {
  const isText = isTextOrMissing(before) && isTextOrMissing(after);

  return (
    <li className="flex flex-col gap-2 py-3">
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-xs font-medium">{label}</span>
        {about && <span className="text-muted-foreground text-xs">of “{about}”</span>}
        {isAnswerKey && (
          <StateMark className="text-xs" state="answerKey" tone="attention">
            Changes the right answer
          </StateMark>
        )}
      </span>

      <ChangedSides
        after={toChangedValue({ isText, names, value: after })}
        before={toChangedValue({ isText, names, value: before })}
        words={{ after: SIDES.after.label, before: SIDES.before.label, none: "None" }}
      />
    </li>
  );
}

export type FieldChange = Extract<StoredChange, { op: "set" }>["fields"][number];

function hasAnswerKey(model: StoredChange["model"]): boolean {
  return model === "Step" || model === "Item" || model === "LanguageLevelTest";
}

function nameOf(value: unknown, names: Names): string | null {
  if (!isJsonObject(value)) {
    return null;
  }

  if (typeof value.text === "string") {
    return value.text;
  }

  const named = Object.values(value).find((entry) => typeof entry === "string" && names.has(entry));

  return typeof named === "string" ? (names.get(named) ?? null) : null;
}

/**
 * A flag or a number says little alone, so a value inside an option, an item or a graph's skill
 * is shown with what that part is: its own `text`, or the title of the row its id names.
 */
function findAbout({
  content,
  names,
  path,
}: {
  content: unknown;
  names: Names;
  path: string;
}): string | null {
  const keys = path.split(".");

  if (keys.at(-1) === "text") {
    return null;
  }

  const parents = keys
    .slice(0, -1)
    .map((_, index) =>
      keys
        .slice(0, index + 1)
        .reduce<unknown>(
          (value, key) =>
            isJsonObject(value) || Array.isArray(value) ? Reflect.get(value, key) : null,
          content,
        ),
    );

  return parents.map((parent) => nameOf(parent, names)).findLast((name) => name !== null) ?? null;
}

/** A text field is one value; JSON shows each value that differs, the way approving writes it. */
function toValueChanges({
  field,
  model,
  names,
}: {
  field: FieldChange;
  model: StoredChange["model"];
  names: Names;
}): ShownChange[] {
  if (typeof field.before === "string" || typeof field.after === "string") {
    return [
      {
        about: null,
        after: field.after,
        before: field.before,
        isAnswerKey: false,
        path: field.field,
      },
    ];
  }

  return listContentValueChanges({ ...field, of: model === "Item" ? "item" : "screen" }).map(
    (value) => ({
      ...value,
      about:
        findAbout({ content: field.before, names, path: value.path }) ??
        findAbout({ content: field.after, names, path: value.path }),
      isAnswerKey: value.isAnswerKey && hasAnswerKey(model),
      path: `${field.field}.${value.path}`,
    }),
  );
}

export function FieldChanges({
  compact,
  field,
  model,
  names,
}: {
  compact: boolean;
  field: FieldChange;
  model: StoredChange["model"];
  names: Names;
}) {
  const isJson = typeof field.before !== "string" && typeof field.after !== "string";

  return (
    <>
      <ul className="divide-y">
        {toValueChanges({ field, model, names }).map((change) => (
          <ValueChange
            about={change.about}
            after={change.after}
            before={change.before}
            isAnswerKey={change.isAnswerKey}
            key={change.path}
            label={FIELD_LABELS[change.path] ?? pathInWords(change.path)}
            names={names}
          />
        ))}
      </ul>

      {isJson && !compact && (
        <div className="grid gap-x-3 md:grid-cols-2">
          <AdminJson label={`Whole ${field.field} before`} value={field.before} />
          <AdminJson label={`Whole ${field.field} after`} value={field.after} />
        </div>
      )}
    </>
  );
}
