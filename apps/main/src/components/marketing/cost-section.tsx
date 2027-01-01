import { MonthlyPrice } from "@/components/pricing/monthly-price";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { PaperSheet, Scene, placeStyle } from "@zoonk/ui/components/poster";
import { type Tone, em } from "@zoonk/ui/components/poster-field";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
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

type StudyApp = { icon: LucideIcon; name: string };

/** The kinds of app people keep to study with, each something Plus does too. */
async function getStudyApps(): Promise<StudyApp[]> {
  const t = await getExtracted("marketing");

  return [
    {
      icon: CalendarDaysIcon,
      name: t({
        description:
          "[study-app] Under an app's icon in a drawn phone folder: the kind of app it is, one that plans what to study. One short word if you can.",
        message: "Planner",
      }),
    },
    {
      icon: LayersIcon,
      name: t({
        description:
          "[study-app] Under an app's icon in a drawn phone folder: the kind of app it is, one that brings back what was studied so it isn't forgotten, such as with flashcards. One short word if you can.",
        message: "Review",
      }),
    },
    {
      icon: ListChecksIcon,
      name: t({
        description:
          "[study-app] Under an app's icon in a drawn phone folder: the kind of app it is, one with questions to practice. One short word if you can.",
        message: "Quizzes",
      }),
    },
    {
      icon: MessageCircleIcon,
      name: t({
        description:
          "[study-app] Under an app's icon in a drawn phone folder: the kind of app it is, a chat with an AI. Two short words at most.",
        message: "AI chat",
      }),
    },
    {
      icon: LanguagesIcon,
      name: t({
        description:
          "[study-app] Under an app's icon in a drawn phone folder: the kind of app it is, one for learning languages. One short word if you can.",
        message: "Languages",
      }),
    },
    {
      icon: PenLineIcon,
      name: t({
        description:
          "[study-app] Under an app's icon in a drawn phone folder: the kind of app it is, one that corrects essays. One short word if you can.",
        message: "Essays",
      }),
    },
    {
      icon: TimerIcon,
      name: t({
        description:
          "[study-app] Under an app's icon in a drawn phone folder: the kind of app it is, one with timed practice exams. One short word if you can.",
        message: "Mock exams",
      }),
    },
    {
      icon: NetworkIcon,
      name: t({
        description:
          "[study-app] Under an app's icon in a drawn phone folder: the kind of app it is, one that draws mind maps. Two short words at most.",
        message: "Mind maps",
      }),
    },
    {
      icon: CodeIcon,
      name: t({
        description:
          "[study-app] Under an app's icon in a drawn phone folder: the kind of app it is, one to practice programming. One short word if you can.",
        message: "Code",
      }),
    },
  ];
}

async function FolderPaper({ apps }: { apps: readonly StudyApp[] }) {
  return (
    <div className="grid grid-cols-3 gap-x-[1.1em] gap-y-[1.15em] pe-[0.5em]">
      {apps.map(({ icon: Icon, name }) => (
        <div className="flex min-w-0 flex-col items-center gap-[0.45em]" key={name}>
          <span className="grid size-[4.3em] place-items-center rounded-[1.1em] border-[0.13em] border-current bg-(--school-sheet)">
            <Icon className="size-[2em]" strokeWidth={1.8} />
          </span>
          <span className="max-w-full text-center text-[0.86em] leading-[1.15em] font-medium">
            {name}
          </span>
        </div>
      ))}
    </div>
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
  tone = "peach",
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
          <PaperSheet at={[-20, 90, 400, -6]} phone={[6, 24, 268, -6]}>
            <FolderPaper apps={apps} />
          </PaperSheet>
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
