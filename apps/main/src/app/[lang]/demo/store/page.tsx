import { em } from "@/components/marketing/index-hero";
import { MapPicture, Plate, Said, Scene, Stem } from "@/components/marketing/site-pieces";
import { SiteLogo } from "@/components/public/site-logo";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { STORE_FRAMES } from "@/lib/public/store-frames";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import "@/components/public/public-site.css";
import "./store.css";

export const metadata: Metadata = { robots: { follow: false, index: false } };
export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export default async function Store() {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  const captions: Record<(typeof STORE_FRAMES)[number]["id"], ReactNode> = {
    exams: t.rich({
      description:
        "Store screenshot headline. Mock exams have the same time limit as the real exam. Two very short lines, ending with the highlighted phrase.",
      message: "Mock exams, <em>timed like the real one</em>",
      values: { em },
    }),
    lesson: t.rich({
      description:
        "Store screenshot headline. Two short lines, ending with the highlighted phrase.",
      message: "Learn in <em>short lessons</em>",
      values: { em },
    }),
    map: t.rich({
      description:
        "Store screenshot headline. Two short lines, ending with the highlighted phrase.",
      message: "A mind map of <em>any topic</em>",
      values: { em },
    }),
    mistakes: t.rich({
      description:
        "Store screenshot headline. You get to try questions you missed again. Two short lines, ending with the highlighted phrase.",
      message: "Your mistakes <em>come back</em>",
      values: { em },
    }),
    notes: t.rich({
      description:
        "Store screenshot headline about using your class notes to study. Two short lines, ending with the highlighted phrase.",
      message: "Learn from <em>your own notes</em>",
      values: { em },
    }),
    plan: t.rich({
      description:
        "Store screenshot headline. Two short sentences on two lines. End the second with the highlighted phrase, including its punctuation.",
      message: "Type a goal. Get your <em>study plan.</em>",
      values: { em },
    }),
    speaking: t.rich({
      description:
        "Store screenshot headline for spoken language practice. Two short lines, ending with the highlighted phrase.",
      message: "Practice <em>speaking out loud</em>",
      values: { em },
    }),
    tutor: t.rich({
      description:
        "Store screenshot headline. Two short lines, ending with the highlighted phrase.",
      message: "Ask your tutor <em>anything</em>",
      values: { em },
    }),
  };

  return (
    <main className="st st-store max-w-column mx-auto flex flex-col gap-12 p-6">
      <header data-frame="feature">
        <SiteLogo className="size-20" />
        <h1 className="st-display">
          {t.rich({
            description:
              "Google Play feature graphic. One short line ending with the highlighted phrase.",
            message: "A study plan for <em>any goal</em>",
            values: { em },
          })}
        </h1>
      </header>
      {STORE_FRAMES.map(({ id, plate }) => (
        <section className="flex flex-col gap-6" data-frame={id} key={id}>
          <header>
            <h2 className="st-display">{captions[id]}</h2>
            {id === "exams" && <p>{t("Requires Zoonk Plus")}</p>}
          </header>
          <Scene>
            {id === "plan" && (
              <>
                <Said lead={t("I want to")} words={goals["exam-prep"]} />
                <Stem />
              </>
            )}
            {id === "exams" && (
              <>
                <Plate alt="" className="st-store-task" name="mockPlan" />
                <Stem />
              </>
            )}
            <Plate alt="" eager={id === "plan"} name={plate} />
            {id === "map" && (
              <>
                <Stem center />
                <MapPicture alt="" id="atom" />
              </>
            )}
          </Scene>
        </section>
      ))}
    </main>
  );
}
