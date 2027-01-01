import { MonthlyPrice } from "@/components/pricing/monthly-price";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Drawing, Scene, placeStyle } from "@zoonk/ui/components/poster";
import { type Tone, em } from "@zoonk/ui/components/poster-field";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import {
  CalendarDaysIcon,
  ChevronRightIcon,
  CodeIcon,
  LanguagesIcon,
  LayersIcon,
  ListChecksIcon,
  type LucideIcon,
  MessageCircleIcon,
  NetworkIcon,
  PenLineIcon,
  TimerIcon,
} from "lucide-react";
import { getExtracted } from "next-intl/server";

const PLAN = "Zoonk Plus";

/** `hue` is its icon's color, as every app has one of its own. */
type StudyApp = { hue: number; icon: LucideIcon; name: string };

/** The kinds of app people keep to study with, each something Plus does too. */
async function getStudyApps(): Promise<StudyApp[]> {
  const t = await getExtracted("marketing");

  return [
    {
      hue: 255,
      icon: CalendarDaysIcon,
      name: t({
        description:
          "Under an app's icon in a drawn phone folder: the kind of app it is, one that plans what to study. One short word if you can.",
        message: "Planner",
      }),
    },
    {
      hue: 300,
      icon: LayersIcon,
      name: t({
        description:
          "[noun] Under an app's icon in a drawn phone folder: the kind of app it is, one that brings back what was studied so it isn't forgotten, such as with flashcards. One short word if you can.",
        message: "Review",
      }),
    },
    {
      hue: 185,
      icon: ListChecksIcon,
      name: t({
        description:
          "Under an app's icon in a drawn phone folder: the kind of app it is, one with questions to practice. One short word if you can.",
        message: "Quizzes",
      }),
    },
    {
      hue: 345,
      icon: MessageCircleIcon,
      name: t({
        description:
          "Under an app's icon in a drawn phone folder: the kind of app it is, a chat with an AI. Two short words at most.",
        message: "AI chat",
      }),
    },
    {
      hue: 150,
      icon: LanguagesIcon,
      name: t({
        description:
          "[language-subject] Under an app's icon in a drawn phone folder: the kind of app it is, one for learning languages. One short word if you can.",
        message: "Languages",
      }),
    },
    {
      hue: 50,
      icon: PenLineIcon,
      name: t({
        description:
          "Under an app's icon in a drawn phone folder: the kind of app it is, one that corrects essays. One short word if you can.",
        message: "Essays",
      }),
    },
    {
      hue: 20,
      icon: TimerIcon,
      name: t({
        description:
          "Under an app's icon in a drawn phone folder: the kind of app it is, one with timed practice exams. One short word if you can.",
        message: "Mock exams",
      }),
    },
    {
      hue: 275,
      icon: NetworkIcon,
      name: t({
        description:
          "Under an app's icon in a drawn phone folder: the kind of app it is, one that draws mind maps. Two short words at most.",
        message: "Mind maps",
      }),
    },
    {
      hue: 225,
      icon: CodeIcon,
      name: t({
        description:
          "Under an app's icon in a drawn phone folder: the kind of app it is, one to practice programming. One short word if you can.",
        message: "Code",
      }),
    },
  ];
}

/** The apps as a phone keeps them, in a folder. */
function AppFolder({ apps }: { apps: readonly StudyApp[] }) {
  return (
    <ul className="st-folder">
      {apps.map(({ hue, icon: Icon, name }) => {
        const style: CSSPropertiesWithVariables = { "--hue": String(hue) };

        return (
          <li key={name} style={style}>
            <span>
              <Icon />
            </span>
            {name}
          </li>
        );
      })}
    </ul>
  );
}

/** The same jobs in one app, and what it costs. */
function OneApp({ apps }: { apps: readonly StudyApp[] }) {
  return (
    <div
      className="st-piece st-one"
      style={placeStyle({ at: [205, 250, 390, 3], layer: 3, phone: [92, 196, 268, 3] })}
    >
      <p className="st-one-name">
        <span aria-hidden="true" className="st-one-app">
          <ZoonkLogo />
        </span>
        {PLAN}
      </p>
      <MonthlyPrice />
      <span aria-hidden="true" className="st-one-jobs">
        {apps.map(({ icon: Icon, name }) => (
          <Icon key={name} />
        ))}
      </span>
    </div>
  );
}

/** What Plus costs, beside what it stands in for: apps by what they do, never by name or price. */
export async function CostSection({
  flip = false,
  tone = "mint",
}: {
  flip?: boolean;
  tone?: Tone;
}) {
  const [t, apps] = await Promise.all([getExtracted("marketing"), getStudyApps()]);

  return (
    <IdeaField
      flip={flip}
      headline={t.rich({
        description:
          "Over a drawing of nine study apps in a phone folder, and one app that does what all of them do. <em> marks the part on its own line.",
        message: "A folder of apps. <em>Or just one.</em>",
        values: { em },
      })}
      lead={t("One subscription covers every goal you have: the exam, the language, the next job.")}
      scene={
        <Scene height={860} phone={560}>
          <Drawing at={[10, 50, 420, -5]} phone={[10, 16, 284, -5]}>
            <AppFolder apps={apps} />
          </Drawing>
          <OneApp apps={apps} />
        </Scene>
      }
      tone={tone}
    >
      <Link className="st-more st-idea-link" href="/pricing">
        {t("See prices")}
        <ChevronRightIcon aria-hidden="true" />
      </Link>
    </IdeaField>
  );
}
