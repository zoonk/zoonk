import { type Filter } from "@zoonk/db";

/**
 * The only problems whose words a model of ours may be given. The rest are a visitor's own words,
 * which anyone can type: they're for the company's team to read, and for its own AI only as a
 * customer's text. Every read that ends in a prompt starts from this.
 */
export const FOR_OUR_MODELS = { fromVisitor: false } satisfies Filter<"brandProblems">;
