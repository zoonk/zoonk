import { z } from "zod";
import { type CompanyEditor, type CompanyProduct } from "../../companies/get-company-editor";
import { type BrandRole } from "../team/roles";

/** Why a tool got nothing, for whoever asked to read and act on. */
export type CapabilityRefusal =
  | { message: string; status: "invalid" | "notFound" }
  /** Without a plan a company makes one lesson, and this is past it. */
  | { status: "subscriptionNeeded" }
  | { status: "tooManyWaiting" };

type CapabilityResult<Output> = CapabilityRefusal | { data: Output; status: "ok" };

/** What JSON holds. A `Date` isn't, and one tool that promises it leaves an AI with no tools at all. */
type Json =
  | boolean
  | number
  | string
  | null
  | undefined
  | readonly Json[]
  | { [key: string]: Json };

type CapabilitySpec<Input extends z.ZodObject, Output> = {
  /** Its command after `zoonk brand` or `zoonk team`, the group of its product. */
  command: string;
  /** Says what it does and when to use it, for an AI choosing among them. */
  description: string;
  /** Ends something that was there, so an AI's app can ask its person first. */
  destructive?: boolean;
  /** `propose` stores something for a person to approve. Nothing here changes what people see. */
  effect: "propose" | "read";
  fileInputs?: readonly string[];
  input: Input;
  name: string;
  /** Works without a subscription too. */
  open?: boolean;
  output: z.ZodType<Output>;
  /** GET when left out. */
  method?: "GET" | "POST";
  /** Its address after `/v1/companies/{company}`; `{name}` is an input. */
  path: string;
  /** Which kinds of company it's for; a public page's alone when left out. */
  products?: readonly CompanyProduct[];
  reachesOut?: boolean;
  role: BrandRole;
  run: (
    actor: CompanyEditor,
    input: z.output<Input>,
  ) => Promise<CapabilityResult<z.input<z.ZodType<Output>>>>;
  /** For a person picking from a list; `description` is for an AI. */
  summary: string;
  /** In place of `description` where a company trains its people, when that names what only a public page has. */
  teamsDescription?: string;
  /** The same for `summary`. */
  teamsSummary?: string;
  title: string;
};

export type BrandCapability = Omit<
  CapabilitySpec<z.ZodObject, unknown>,
  | "destructive"
  | "fileInputs"
  | "input"
  | "method"
  | "open"
  | "output"
  | "products"
  | "reachesOut"
  | "run"
> & {
  destructive: boolean;
  fileInputs: readonly string[];
  input: z.ZodObject;
  method: "GET" | "POST";
  open: boolean;
  output: z.ZodType;
  products: readonly CompanyProduct[];
  reachesOut: boolean;
  /** Runs only for an actor `runBrandCapability` already checked. */
  run: (actor: CompanyEditor, input: unknown) => Promise<CapabilityResult<unknown>>;
};

/** A day goes out as `z.iso.date()`, and a moment as `z.iso.datetime()`. */
export function defineCapability<Input extends z.ZodObject, Output extends Json>(
  spec: CapabilitySpec<Input, Output>,
): BrandCapability {
  return {
    ...spec,
    destructive: spec.destructive ?? false,
    fileInputs: spec.fileInputs ?? [],
    method: spec.method ?? "GET",
    open: spec.open ?? false,
    products: spec.products ?? ["brands"],
    reachesOut: spec.reachesOut ?? false,
    run: async (actor, input) => {
      const parsed = spec.input.safeParse(input);

      if (!parsed.success) {
        return { message: z.prettifyError(parsed.error), status: "invalid" };
      }

      const result = await spec.run(actor, parsed.data);

      return result.status === "ok"
        ? { data: spec.output.parse(result.data), status: "ok" }
        : result;
    },
  };
}
