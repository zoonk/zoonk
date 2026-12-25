import { type Feedback, db, foundRow, tables } from "@zoonk/db";
import { type FixtureAttrs } from "./_utils/fixture-attrs";

export async function feedbackFixture(attrs?: FixtureAttrs<Feedback, "context">) {
  return db
    .insert(tables.feedback)
    .values({ context: { screen: "test" }, message: "Test feedback message", ...attrs })
    .returning()
    .then(foundRow);
}
