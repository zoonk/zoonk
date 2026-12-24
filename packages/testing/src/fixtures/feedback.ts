import { type Feedback, prisma } from "@zoonk/db";
import { type FixtureAttrs, jsonAttrs } from "./_utils/fixture-attrs";

export async function feedbackFixture(attrs?: FixtureAttrs<Feedback, "context">) {
  return prisma.orm.public.Feedback.create({
    context: { screen: "test" },
    message: "Test feedback message",
    ...jsonAttrs(attrs),
  });
}
