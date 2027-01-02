import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { z } from "zod";
import { type Resolution, changedFields, refuse } from "../_utils/resolved-change";
import { readFixClip, vocabularyClipNeed } from "../_utils/vocabulary-voice";
import {
  type FieldChange,
  type FixContext,
  defineFixHandler,
  fieldChangeSchema,
  fieldTargets,
  idSchema,
  setFieldsSchema,
  toRevertedSet,
  toSetProposal,
} from "./fix-handler";
import {
  type Clip,
  TABLE,
  TEXT_FIELD,
  UNIT_KIND,
  type VocabularyModel,
  type VocabularyRow,
  clipSchema,
  loadRow,
  resolveClip,
  romanizationSchema,
  toClipData,
} from "./vocabulary-row";
import { checkVocabularyText, textProblem } from "./vocabulary-text";

/** Text saved by a writer never has outer spaces, and a composed and decomposed accent read alike. */
function toStoredText(value: string): string {
  return value.trim().normalize("NFC");
}

const setValuesSchema = z.strictObject({
  romanization: romanizationSchema,
  sentence: z.string().optional(),
  word: z.string().optional(),
});

function valuesProblem({
  model,
  values,
}: {
  model: VocabularyModel;
  values: z.infer<typeof setValuesSchema>;
}): string | null {
  const other = model === "Word" ? "sentence" : "word";

  if (values[other] !== undefined) {
    return `A ${model} fix may set ${TEXT_FIELD[model]} and romanization.`;
  }

  const text = values[TEXT_FIELD[model]];

  return text !== undefined && toStoredText(text).length === 0
    ? `${TEXT_FIELD[model]} must be text that isn't blank.`
    : null;
}

/**
 * New text replaces the clip too. `after` is null for the clip the fix voices for it, and a revert
 * puts the replaced clip back instead of recording the old text again.
 */
const clipChangeSchema = z.object({ after: clipSchema.nullable(), before: clipSchema });

type SetStored<Model extends VocabularyModel> = {
  clip?: z.infer<typeof clipChangeSchema>;
  fields: FieldChange[];
  id: string;
  model: Model;
  op: "set";
};

type SetProposed<Model extends VocabularyModel> = {
  /** New text that says exactly what the clip already says, such as "12" spelled out as it's read. */
  keepClip?: true;
  /** Only a revert sends it: the clip its old text had. */
  restoredClip?: Clip;
  id: string;
  model: Model;
  set: Record<string, unknown>;
};

function changesReading(
  row: { romanization: string | null; text: string },
  text: string | undefined,
  romanization: string | null | undefined,
) {
  return (
    (romanization !== undefined && romanization !== row.romanization) ||
    (text !== undefined && text.toLowerCase() !== row.text.toLowerCase())
  );
}

async function resolveSet<Model extends VocabularyModel>(
  db: TransactionClient,
  { id, keepClip, model, restoredClip, set }: SetProposed<Model>,
): Promise<Resolution<SetStored<Model>>> {
  const parsed = setValuesSchema.safeParse(set);

  if (!parsed.success) {
    return refuse(`A ${model} fix may set ${TEXT_FIELD[model]} and romanization.`);
  }

  const problem = valuesProblem({ model, values: parsed.data });

  if (problem) {
    return refuse(problem);
  }

  const row = await loadRow(db, { id, model });

  if (!row) {
    return refuse(`No ${model} with id ${id}.`);
  }

  const sent = parsed.data[TEXT_FIELD[model]];
  const text = sent === undefined ? undefined : toStoredText(sent);

  const checked = checkVocabularyText({
    language: row.targetLanguage,
    row,
    sentRomanization: parsed.data.romanization,
    text,
  });

  if ("problem" in checked) {
    return refuse(checked.problem);
  }

  const fields = changedFields({ [TEXT_FIELD[model]]: row.text, romanization: row.romanization }, [
    ...(text === undefined ? [] : [[TEXT_FIELD[model], text] as const]),
    ...(checked.romanization === undefined
      ? []
      : [["romanization", checked.romanization] as const]),
  ]);

  if (fields.length === 0) {
    return refuse(`${model} ${id} already has these values.`);
  }

  if (row.readingKey && changesReading(row, text, checked.romanization)) {
    return refuse(
      `Declare the new reading in the lesson’s setScreens ${TABLE[model]} so it gets its own recording.`,
    );
  }

  const changesText = text !== undefined && text !== row.text;
  const collision = changesText ? await textProblem(db, { id, model, row, text }) : null;

  if (collision) {
    return refuse(collision);
  }

  const clips = await resolveClip(db, { changesText, id, keepClip, model, restoredClip });

  if ("problem" in clips) {
    return refuse(clips.problem);
  }

  const { after, before } = clips;
  const clip = before ? { clip: { after: after ?? null, before } } : {};

  const media =
    changesText && !after
      ? vocabularyClipNeed({
          language: row.targetLanguage,
          model,
          orgSlug: row.organization.slug,
          reading: row.reading,
          text,
        })
      : [];

  return {
    effects: media.length > 0 ? [{ id, kind: "voiceOwed", model }] : [],
    media,
    ok: true,
    stored: { ...clip, fields, id, model, op: "set" },
    unit: { id, kind: UNIT_KIND[model] },
  };
}

function setValues(fields: readonly FieldChange[]) {
  return new Map(fields.map((field) => [field.field, field.after]));
}

/**
 * New text takes the clip the fix voiced for it, or the one a revert puts back; a language with no
 * voice keeps no clip, since an old one would say the old text.
 */
function clipData({
  after,
  context,
  model,
  row,
  text,
}: {
  after: Clip | null;
  context: FixContext;
  model: VocabularyModel;
  row: VocabularyRow;
  text: string;
}) {
  if (after) {
    return toClipData(after);
  }

  if (!isTTSSupportedLanguage(row.targetLanguage)) {
    return {
      audioGeneratedAt: null,
      audioModel: null,
      audioPromptVersion: null,
      audioRunId: null,
      audioUrl: null,
    };
  }

  return readFixClip(context, { language: row.targetLanguage, model, reading: row.reading, text });
}

async function applySet(
  tx: TransactionClient,
  { context, stored }: { context: FixContext; stored: SetStored<VocabularyModel> },
): Promise<void> {
  const values = setValues(stored.fields);
  const text = values.get(TEXT_FIELD[stored.model]);

  const romanization = values.has("romanization")
    ? { romanization: z.string().nullable().parse(values.get("romanization")) }
    : {};

  const row = await loadRow(tx, stored);

  if (!row) {
    throw new Error(`${stored.model} ${stored.id} is gone`);
  }

  const voiced =
    typeof text === "string"
      ? {
          audioFailures: 0,
          ...(stored.clip &&
            clipData({ after: stored.clip.after, context, model: stored.model, row, text })),
        }
      : {};

  if (stored.model === "Word") {
    foundRow(
      await tx
        .update(tables.words)
        .set({ ...romanization, ...voiced, ...(typeof text === "string" ? { word: text } : {}) })
        .where(eq(tables.words.id, stored.id))
        .returning({ id: tables.words.id }),
    );

    return;
  }

  foundRow(
    await tx
      .update(tables.sentences)
      .set({ ...romanization, ...voiced, ...(typeof text === "string" ? { sentence: text } : {}) })
      .where(eq(tables.sentences.id, stored.id))
      .returning({ id: tables.sentences.id }),
  );
}

/** The whole row too: two changes to one row would each pass its checks against the old row. */
function setTargets(stored: SetStored<VocabularyModel>) {
  return [
    ...fieldTargets(stored),
    { id: stored.id, model: stored.model, part: "row" },
    ...(stored.clip ? [{ id: stored.id, model: stored.model, part: "audio" }] : []),
  ];
}

const RULES = {
  Sentence:
    "A shared sentence's text and romanization. One that can be said more than one way has a row for each, whose reading a lesson changes by declaring the sentence in its setScreens. New text can't match another sentence of the language. A new clip is voiced before it can be approved, and approving writes both; { keepClip: true } next to set keeps the clip it has instead, for new text that says exactly what the clip already says (a number in digits spelled out the way the clip reads it), and the approver hears it. A revert puts the old text's clip back. Every lesson showing it changes at once: its spoken screens copy the new text, and its word orders are written again.",
  Word: "A shared word's text and romanization. New text can't match another word of the language, and only its case can change while lessons' reading, fill-in-the-blank or distractor tiles find it by its text: fix those tiles first. A new clip is voiced before it can be approved, and approving writes both; { keepClip: true } next to set keeps the clip it has instead, for new text that says exactly what the clip already says, and the approver hears it. A revert puts the old text's clip back. Pronunciation guides stay unless the fix sets them (WordPronunciation).",
} as const satisfies Record<VocabularyModel, string>;

function vocabularySet<Model extends VocabularyModel>(model: Model) {
  return defineFixHandler({
    apply: (tx, stored, context) => applySet(tx, { context, stored }),
    model,
    op: "set",
    proposal: {
      fields: [TEXT_FIELD[model], "romanization"],
      rules: RULES[model],
      schema: z.strictObject({
        id: idSchema,
        keepClip: z.literal(true).optional(),
        model: z.literal(model),
        set: setFieldsSchema,
      }),
    },
    resolve: (db, proposed: SetProposed<Model>) => resolveSet(db, proposed),
    revert: (db, stored) =>
      resolveSet(db, { ...toRevertedSet(stored), restoredClip: stored.clip?.before }),
    stored: z.object({
      clip: clipChangeSchema.optional(),
      fields: z.array(fieldChangeSchema).min(1),
      id: idSchema,
      model: z.literal(model),
      op: z.literal("set"),
    }),
    table: TABLE[model],
    targets: (stored) => setTargets(stored),
    toProposed: (stored) => ({
      ...toSetProposal(stored),
      restoredClip: stored.clip?.after ?? undefined,
    }),
  });
}

export const wordSet = vocabularySet("Word");
export const sentenceSet = vocabularySet("Sentence");
