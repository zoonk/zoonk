import { type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type AttachedCopies } from "../../brands/attachments/_utils/attached-copies";
import { type COMPANY_WRITER, type STAFF_WRITER } from "../../library/courses/whole-course";
import { companyLinkProblem } from "../_utils/company-links";
import { companyRowProblem } from "../_utils/company-rows";
import { type FixScope } from "../_utils/fix-scope";
import { type Json, type Resolution, refuse } from "../_utils/resolved-change";
import { type ProducedContentFixMedia } from "../media-schema";

export const idSchema = uuidSchema();

export const fieldChangeSchema = z.object({ after: z.json(), before: z.json(), field: z.string() });

export type FieldChange = { after: Json; before: Json; field: string };

export const setFieldsSchema = z
  .record(z.string(), z.json())
  .refine((fields) => Object.keys(fields).length > 0, { error: "Set at least one field" })
  .meta({ description: "Each field's whole new value" });

/** One thing a stored change writes, such as a row's field, its retirement or its picture. */
export type FixTarget = { id: string; model: string; part: string };

export const planRootsSchema = z.object({
  blueprintIds: z.array(idSchema).optional(),
  chapterIds: z.array(idSchema).optional(),
  courseIds: z.array(idSchema).optional(),
  itemIds: z.array(idSchema).optional(),
  lessonIds: z.array(idSchema).optional(),
  skillIds: z.array(idSchema).optional(),
});

export type PlanRoots = z.infer<typeof planRootsSchema>;

export type FixContext = {
  copies: AttachedCopies;
  /** Who approved it, whom the work it leads to is owed to. Absent while an undo is prepared. */
  deciderId?: string;
  fixId: string;
  media: ReadonlyMap<string, ProducedContentFixMedia>;
  now: Date;
  /** Who wrote the words, as provenance names them: Zoonk's staff or the company itself. */
  writer: typeof COMPANY_WRITER | typeof STAFF_WRITER;
};

/** Who may propose an operation. A company reaches only its own rows with it. */
export type FixAudience = "company" | "everyone" | "staff";

type OperationGuide = { example?: Json; fields?: readonly string[]; rules: string };

type FixHandlerSpec<Model extends string, Proposed, Stored extends { id: string }> = {
  /** Staff only unless a handler says otherwise. */
  audience?: FixAudience;
  model: Model;
  /** The part of a proposal whose ids the proposer chose; all of it unless the server adds its own. */
  named?: (proposed: Proposed) => unknown;
  /** The key a proposal carries (`set`, `retire`…) and the stored change's `op`. */
  op: string;
  /** Present for an operation the CLI may propose; an operation only a revert builds has none. */
  proposal?: {
    /** What a company's AI reads instead, where staff's fields or rules name what only staff can do. */
    company?: OperationGuide;
    /** What the AI of a company that trains its people reads, where a public page's rules don't fit it. */
    teams?: OperationGuide;
    example?: Json;
    fields?: readonly string[];
    rules: string;
    schema: z.ZodType<Proposed>;
  };
  stored: z.ZodType<Stored>;
  /** Where the rows this handler writes live, so approval locks them before checking them. */
  table: string;
  resolve: (
    db: TransactionClient,
    proposed: Proposed,
    scope: FixScope,
  ) => Promise<Resolution<Stored>>;
  /** What approving prepares again, so a rule added later still applies to a waiting fix. */
  toProposed: (stored: Stored) => Proposed;
  revert: (
    db: TransactionClient,
    stored: Stored,
    context: FixContext,
    scope: FixScope,
  ) => Promise<Resolution<unknown>>;
  /** What undoing it touches, for a change whose own row is gone by then; the row unless it says. */
  undoes?: (stored: Stored) => string;
  apply: (tx: TransactionClient, stored: Stored, context: FixContext) => Promise<void>;
  /**
   * The reviewed clips a change prepared again at approval no longer needs, when it differs from
   * the stored one only by linking shared rows created since; null for any other difference.
   */
  linkedSince?: (stored: Stored, fresh: unknown) => string[] | null;
  targets: (stored: Stored) => FixTarget[];
  lockIds?: (stored: Stored) => string[];
  planRoots?: (stored: Stored) => PlanRoots;
};

export type FixHandler<Model extends string = string, Stored = unknown> = {
  apply: (tx: TransactionClient, stored: unknown, context: FixContext) => Promise<void>;
  audience: FixAudience;
  linkedSince: (stored: unknown, fresh: unknown) => string[] | null;
  lockRows: (stored: unknown) => { ids: string[]; table: string };
  model: Model;
  op: string;
  planRoots: (stored: unknown) => PlanRoots;
  propose: (
    db: TransactionClient,
    proposed: unknown,
    scope: FixScope,
  ) => Promise<Resolution<unknown>>;
  proposal: {
    company?: OperationGuide;
    example?: Json;
    fields: readonly string[];
    teams?: OperationGuide;
    rules: string;
  } | null;
  reprepare: (
    db: TransactionClient,
    stored: unknown,
    scope: FixScope,
  ) => Promise<Resolution<unknown>>;
  revert: (
    db: TransactionClient,
    stored: unknown,
    context: FixContext,
    scope: FixScope,
  ) => Promise<Resolution<unknown>>;
  stored: z.ZodType<Stored>;
  targets: (stored: unknown) => FixTarget[];
};

/** What's wrong in the shape the value came closest to, since "Invalid input" tells nobody what to fix. */
function toLeafIssues(issue: z.core.$ZodIssue, path: PropertyKey[] = []): string[] {
  const at = [...path, ...issue.path];

  const [closest] =
    issue.code === "invalid_union"
      ? issue.errors.toSorted((left, right) => left.length - right.length)
      : [];

  return closest && closest.length > 0
    ? closest.flatMap((inner) => toLeafIssues(inner, at))
    : [`${at.map(String).join(".") || "change"}: ${issue.message}`];
}

export function describeIssues(error: z.ZodError): string {
  return error.issues.flatMap((issue) => toLeafIssues(issue)).join("; ");
}

/**
 * Each model's operation keeps its rules, writes and inverse in one place. The registry calls it
 * with stored changes it reads back from the database, so each call parses them with this
 * handler's own schema first.
 */
export function defineFixHandler<Model extends string, Proposed, Stored extends { id: string }>(
  spec: FixHandlerSpec<Model, Proposed, Stored>,
): FixHandler<Model, Stored> {
  const read = (stored: unknown) => spec.stored.parse(stored);
  const audience = spec.audience ?? "staff";

  async function reachProblem(
    db: TransactionClient,
    named: unknown,
    scope: FixScope,
  ): Promise<string | null> {
    if (scope.kind === "staff") {
      return audience === "company"
        ? `Only a company changes its own ${spec.model} this way.`
        : null;
    }

    if (audience === "staff") {
      return `${spec.model} can't change this way.`;
    }

    return companyRowProblem(db, named, scope);
  }

  async function resolveInScope(db: TransactionClient, proposed: Proposed, scope: FixScope) {
    const linkProblem = scope.kind === "company" ? companyLinkProblem(proposed) : null;

    if (linkProblem) {
      return refuse(linkProblem);
    }

    const problem = await reachProblem(db, spec.named ? spec.named(proposed) : proposed, scope);
    return problem ? refuse(problem) : spec.resolve(db, proposed, scope);
  }

  return {
    apply: (tx, stored, context) => spec.apply(tx, read(stored), context),
    audience,
    linkedSince: (stored, fresh) => spec.linkedSince?.(read(stored), fresh) ?? null,
    lockRows: (stored) => {
      const change = read(stored);
      return { ids: spec.lockIds?.(change) ?? [change.id], table: spec.table };
    },
    model: spec.model,
    op: spec.op,
    planRoots: (stored) => spec.planRoots?.(read(stored)) ?? {},
    proposal: spec.proposal
      ? {
          ...(spec.proposal.company && { company: spec.proposal.company }),
          ...(spec.proposal.teams && { teams: spec.proposal.teams }),
          ...(spec.proposal.example === undefined ? {} : { example: spec.proposal.example }),
          fields: spec.proposal.fields ?? [],
          rules: spec.proposal.rules,
        }
      : null,
    propose: async (db, proposed, scope) => {
      const parsed = spec.proposal?.schema.safeParse(proposed);

      if (!parsed) {
        return refuse(`${spec.model} has no ${spec.op} operation.`);
      }

      return parsed.success
        ? resolveInScope(db, parsed.data, scope)
        : refuse(`${spec.model} ${spec.op}: ${describeIssues(parsed.error)}`);
    },
    reprepare: (db, stored, scope) => resolveInScope(db, spec.toProposed(read(stored)), scope),
    revert: async (db, stored, context, scope) => {
      const change = read(stored);
      const problem = await reachProblem(db, spec.undoes?.(change) ?? change.id, scope);
      return problem ? refuse(problem) : spec.revert(db, change, context, scope);
    },
    stored: spec.stored,
    targets: (stored) => spec.targets(read(stored)),
  };
}

export function fieldTargets({
  fields,
  id,
  model,
}: {
  fields: readonly { field: string }[];
  id: string;
  model: string;
}): FixTarget[] {
  return fields.map(({ field }) => ({ id, model, part: field }));
}

export function toSetProposal<Model extends string>({
  fields,
  id,
  model,
}: {
  fields: readonly FieldChange[];
  id: string;
  model: Model;
}) {
  return { id, model, set: Object.fromEntries(fields.map((field) => [field.field, field.after])) };
}

export function toRevertedSet<Model extends string>({
  fields,
  id,
  model,
}: {
  fields: readonly FieldChange[];
  id: string;
  model: Model;
}) {
  return { id, model, set: Object.fromEntries(fields.map((field) => [field.field, field.before])) };
}
