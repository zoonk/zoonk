import { type z } from "zod";
import { type BrandActor } from "../_utils/brand-actor";
import { type BrandRole } from "../team/roles";

/** Why an action can't run now, for a screen to put in words. */
export type BrandActionProblem =
  | "addressRefused"
  | "addressTaken"
  | "addressesFull"
  | "alreadyMember"
  | "alreadySubscribed"
  | "gone"
  | "languageAdded"
  | "lastOwner"
  | "tooManyAddresses"
  | "unavailable";

export type BrandActionRefusal = { problem: BrandActionProblem; status: "refused" };

export type BrandActionResult =
  | BrandActionRefusal
  | {
      /** Where the person goes next, an address the server built, such as a checkout. */
      returnTo?: string;
      status: "done";
    };

type BrandActionDefinition<Input> = {
  input: z.ZodType<Input>;
  role: Exclude<BrandRole, "member">;
  /** Checks again what it depends on in its own transaction, since two can run at once. */
  run: (actor: BrandActor, input: Input) => Promise<BrandActionResult>;
};

/** Something a person does for their company with one press in the dashboard. */
export function defineBrandAction<Input>({ input, role, run }: BrandActionDefinition<Input>) {
  return {
    bind(value: unknown) {
      const parsed = input.safeParse(value);

      return parsed.success
        ? { input: parsed.data, run: (actor: BrandActor) => run(actor, parsed.data) }
        : null;
    },
    role,
  };
}

/** Something that can wait on zoonk.com for a passkey. */
export function defineApprovedAction<Input, Details>({
  input,
  read,
  returnPath,
  role,
  run,
  ...definition
}: BrandActionDefinition<Input> & {
  /**
   * `always` is for what a stolen session must not do. `fromTools` runs on a person's own press,
   * and needs the passkey only when an AI tool of theirs prepared it.
   */
  passkey: "always" | "fromTools";
  /** What the approver reads, from the rows as they are now. The passkey approves exactly this. */
  read: (
    actor: BrandActor,
    input: Input,
  ) => Promise<BrandActionRefusal | { details: Details; status: "ready" }>;
  /** Where the approver goes back to on the company's site. */
  returnPath: string;
}) {
  return {
    ...definition,
    bind(value: unknown) {
      const parsed = input.safeParse(value);

      return parsed.success
        ? {
            input: parsed.data,
            read: (actor: BrandActor) => read(actor, parsed.data),
            run: (actor: BrandActor) => run(actor, parsed.data),
          }
        : null;
    },
    returnPath,
    role,
  };
}
