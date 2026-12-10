import { getExtracted } from "next-intl/server";
import { ExampleSwitch } from "../example-switch";
import { GOAL_FORM_ID, type MarketingPageContent } from "../marketing-page";
import { HERO_SWITCH_STAGE_CLASS, PhoneScreens, SceneBlock } from "../marketing-stage";
import { getSampleFiles } from "./sample-files";
import { getFreeQuestion } from "./shared-questions";

export async function getYourOwnMaterialPage(): Promise<MarketingPageContent> {
  const [t, files, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getSampleFiles(),
    getFreeQuestion(),
  ]);

  const [first] = files;

  return {
    art: null,
    beats: [
      {
        art: (
          <PhoneScreens
            screens={[
              {
                alt: t({
                  description:
                    "Describes a picture of the app for screen readers: a study plan built from a file.",
                  message:
                    "A study plan built from a biology chapter: its first lessons and the next chapter.",
                }),
                screen: "plan-material",
              },
            ]}
          />
        ),
        body: t("Its lessons follow your file, in its order and with its terms."),
        caption: t({
          description: "What an example shows: the plan built from an attached file.",
          message: "The plan from that file",
        }),
        headline: t("A plan that follows your material."),
      },
    ],
    description: t(
      "Attach your notes, a syllabus or a PDF, and Zoonk builds a study plan from it: short lessons that follow your material. Start free.",
    ),
    example: first?.goal ?? "",
    hero: (
      <ExampleSwitch
        examples={files.map((file) => ({ id: file.screen, label: file.label, words: file.goal }))}
        formId={GOAL_FORM_ID}
        label={t({
          description: "Before an example goal on a chip that writes it into the goal box.",
          message: "Try:",
        })}
        slides={files.map((file, index) => (
          <SceneBlock
            key={file.screen}
            scene={{
              art: (
                <PhoneScreens
                  priority={index === 0}
                  screens={[
                    {
                      alt: t({
                        description:
                          "Describes a picture of the app for screen readers: what Zoonk read from an attached file.",
                        message:
                          "What Zoonk read from {file}: the goal, and the file the plan will follow.",
                        values: { file: file.label },
                      }),
                      screen: file.screen,
                    },
                  ]}
                />
              ),
              caption: file.label,
            }}
            slug="your-own-material"
            stageClassName={HERO_SWITCH_STAGE_CLASS}
          />
        ))}
      />
    ),
    questions: [
      {
        answer: t(
          "PDF, Word and PowerPoint files, text files, photos, scanned pages, pasted text or a link to a page.",
        ),
        id: "what",
        question: t("What can I upload?"),
      },
      {
        answer: t(
          "Yes. If we can't find an exam's official documents, upload its syllabus or guide and the plan follows it.",
        ),
        id: "syllabus",
        question: t("Can I use an exam's syllabus?"),
      },
      freeQuestion,
    ],
    related: ["mind-maps", "study-plan", "short-lessons"],
    title: t("Your own material: a study plan from your PDFs and notes | Zoonk"),
  };
}
