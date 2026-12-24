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
      /** `returnTo` lets in whoever opens it, so it's given once and never kept with the request. */
      opensOnce?: boolean;
      returnTo?: string;
      status: "done";
    };

/** Something a session alone can't do for a company: it runs only once a passkey approves it. */
type BrandActionDefinition<Input, Details> = {
  input: z.ZodType<Input>;
  /** What the approver reads, from the rows as they are now. The passkey approves exactly this. */
  read: (
    actor: BrandActor,
    input: Input,
  ) => Promise<BrandActionRefusal | { details: Details; status: "ready" }>;
  /** Where the approver goes back to on the company's site. */
  returnPath: string;
  role: Exclude<BrandRole, "member">;
  /**
   * Runs after the approval, and checks again what it depends on in its own transaction.
   * `returnTo` replaces the return page with another address the server built, such as a checkout.
   */
  run: (actor: BrandActor, input: Input) => Promise<BrandActionResult>;
};

export function defineBrandAction<Input, Details>({
  input,
  read,
  returnPath,
  role,
  run,
}: BrandActionDefinition<Input, Details>) {
  return {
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
