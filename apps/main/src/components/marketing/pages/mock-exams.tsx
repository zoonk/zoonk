import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { MockResult, MockStart, MockTrend, PlanAfterMock } from "../scenes/mock-scenes";
import { EmptyTrack } from "../scenes/real-thing-pains";

export async function getMockExamsPage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <EmptyTrack />,
    beats: [
      {
        art: <MockStart />,
        body: t(
          "Take the full exam, half of it or one subject. The timer runs like the real one, and you see your result at the end.",
        ),
        fix: t("The same sections, the same clock, the same breaks."),
        pain: t("Practice questions aren't the exam."),
      },
      {
        art: <MockResult />,
        body: t(
          "Your estimated score is a range, with each section under it, and you see what's going well and what to review.",
        ),
        fix: t("A score range, and what it's made of."),
        pain: t("A number alone doesn't tell me what to fix."),
      },
      {
        art: <PlanAfterMock />,
        body: t(
          "What you missed comes sooner, and your wrong answers go to your notebook to practice. Where you clearly know a topic, we offer to skip its lessons.",
        ),
        fix: t("Your plan changes with the result."),
        link: { label: t("How mistake review works"), slug: "mistake-review" },
        pain: t("I take a mock, then go back to the same plan."),
      },
      {
        art: <MockTrend />,
        body: t(
          "Your plan puts one on the same day of the week every few weeks, with full-length ones in the final stretch. Each one adds a bar, so you see where you're heading.",
        ),
        fix: t("Mock exams on your calendar, all the way to exam day."),
        pain: t("One mock isn't enough to know."),
      },
    ],
    description: t(
      "Take a full practice exam with the real exam's sections and clock. Zoonk gives you an estimated score range, section by section, and moves what you missed sooner in your plan.",
    ),
    example: goals["exam-prep"],
    lead: t(
      "A full practice exam with the real exam's sections and clock. Hand it in and get an estimated score range, section by section, and what to study next.",
    ),
    pain: t("I'll find out if I'm ready on exam day."),
    promise: t("Mock exams timed like the real one."),
    questions: [
      {
        answer: t(
          "Mock exams come with a subscription. You can build your plan and study free first.",
        ),
        id: "free",
        pricing: true,
        question: t("Are mock exams free?"),
      },
      {
        answer: t(
          "No. It's our estimate from your answers, shown as a range. It isn't an official score.",
        ),
        id: "official",
        question: t("Is the estimated score official?"),
      },
      {
        answer: t(
          "Any exam whose official format we can read: its sections, its number of questions and its time. If the format isn't published, you can upload the exam's guide.",
        ),
        id: "which",
        question: t("Which exams have mock exams?"),
      },
      {
        answer: t(
          "Yes. Take half the exam, one subject, or a shorter one with multiple-choice questions only.",
        ),
        id: "shorter",
        question: t("Can I take a shorter one?"),
      },
      {
        answer: t(
          "If your exam has a written test, you write it under the same clock and we score it by the exam's own criteria.",
        ),
        id: "written",
        question: t("Does the written part count?"),
      },
    ],
    siblings: {
      slugs: [
        "exam-prep",
        "school-and-college",
        "mistake-review",
        "writing-feedback",
        "study-plan",
        "spaced-review",
      ],
      title: t({
        description:
          "Heading above links to other Zoonk features that go well with this one (such as mock exams or mistake review). It means “what to use alongside it”, not which exams or tools it is compatible with. A short heading, no question mark.",
        message: "What a mock exam works with",
      }),
    },
    title: t("Mock exams timed like the real exam | Zoonk"),
  };
}
