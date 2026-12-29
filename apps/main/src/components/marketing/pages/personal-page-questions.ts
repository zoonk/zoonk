import { getExtracted } from "next-intl/server";
import { type MarketingQuestion } from "./shared-questions";

export async function getPersonalPageQuestions(): Promise<MarketingQuestion[]> {
  const t = await getExtracted("marketing");

  return [
    {
      answer: t({
        description: "Answers “Can I use it as my resume?”",
        message:
          "Yes. Send the link instead of a file. It opens on any phone or computer, no account needed, and shows your latest changes.",
      }),
      id: "resume",
      question: t({
        description:
          "On the Personal page page. Use your country's everyday word for a resume or CV.",
        message: "Can I use it as my resume?",
      }),
    },
    {
      answer: t({
        description:
          "Answers “Do I need a subscription?” on the Personal page page. Addresses: “zoonk.com/@” never changes; in “name.zoonk.me”, “name” stands for the person’s name and the rest never changes.",
        message:
          "No. Your page is at zoonk.com/@ and your username. With a subscription you can also take skill tests, and your page has an address of its own: name.zoonk.me, or a domain you own.",
      }),
      id: "address",
      more: "pricing",
      question: t({
        description: "On the Personal page page: whether having a page takes paying.",
        message: "Do I need a subscription?",
      }),
    },
    {
      answer: t({
        description:
          "Answers “Can I take a test on something I learned elsewhere?” “It” is a skill.",
        message:
          "Yes, with a subscription, if we have a course on it. Add it to your page, pick your level and take the test.",
      }),
      id: "elsewhere",
      question: t({
        description: "On the Personal page page: a skill learned outside Zoonk.",
        message: "Can I take a test on something I learned elsewhere?",
      }),
    },
    {
      answer: t({
        description: "Answers “Do you keep my CV?”",
        message: "No. We read it once to fill in your page, and don’t keep the file.",
      }),
      id: "cv",
      question: t("Do you keep my CV?"),
    },
  ];
}
