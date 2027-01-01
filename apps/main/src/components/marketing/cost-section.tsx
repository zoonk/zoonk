import { MonthlyPrice } from "@/components/pricing/monthly-price";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Drawing, Scene } from "@zoonk/ui/components/poster";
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
import { DrawnCard } from "./poster-art";

const PLAN = "Zoonk Plus";

/** Frosted, so the field shows through it as a phone's wallpaper does. */
const FOLDER = {
  background: "light-dark(rgb(255 255 255 / 42%), rgb(255 255 255 / 13%))",
  borderRadius: "2.4em",
  gridTemplateColumns: "repeat(3, 1fr)",
};

const APP_ICON: CSSPropertiesWithVariables = {
  "--background": "#2050fb",
  background: "linear-gradient(145deg, #133bf1, #2156ff 50%, #3573f3)",
  borderRadius: "24%",
  color: "#fff",
};

type StudyApp = { hue: number; icon: LucideIcon; name: string };

/** The folder's first two rows. Our card lies over the third, where a name would show cut. */
const NAMED_APPS = 6;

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

function AppFolder({ apps }: { apps: readonly StudyApp[] }) {
  return (
    <ul className="grid gap-x-1.5 gap-y-4 p-6" style={FOLDER}>
      {apps.map(({ hue, icon: Icon, name }, index) => (
        <li
          className="flex flex-col items-center gap-2 text-center text-[0.85em] leading-tight font-medium"
          key={name}
        >
          <span
            className="grid h-20 w-20 place-items-center"
            style={{ background: `oklch(0.66 0.17 ${hue})`, borderRadius: "26%", color: "#fff" }}
          >
            <Icon className="size-10" />
          </span>
          {index < NAMED_APPS && name}
        </li>
      ))}
    </ul>
  );
}

/** The one app beside a folder of them: its icon, its price and the same jobs, in our color. */
function OneApp({ apps }: { apps: readonly StudyApp[] }) {
  return (
    <DrawnCard at={[146, 376, 420, 2]} layer={3} phone={[70, 244, 286, 2]} spoken>
      <div className="flex flex-col p-6">
        <p
          className="flex items-center gap-2.5 leading-tight font-semibold tracking-tight"
          style={{ fontSize: "2em" }}
        >
          <span
            aria-hidden="true"
            className="grid size-11 shrink-0 place-items-center"
            style={APP_ICON}
          >
            <ZoonkLogo className="size-7" />
          </span>
          {PLAN}
        </p>
        <MonthlyPrice />
        <ul
          className="mt-6 grid gap-2 border-t pt-5"
          style={{ color: "var(--st-accent)", gridTemplateColumns: `repeat(${apps.length}, 1fr)` }}
        >
          {apps.map(({ icon: Icon, name }) => (
            <li key={name}>
              <Icon aria-hidden="true" className="h-auto w-full" />
              <span className="sr-only">{name}</span>
            </li>
          ))}
        </ul>
      </div>
    </DrawnCard>
  );
}

/** What Plus stands in for is named by what each app does, never by a product or its price: both age. */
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
          <Drawing at={[20, 40, 420, -4]} phone={[12, 14, 284, -4]}>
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
