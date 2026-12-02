import { MOMENTS, MOMENT_RULES } from "@/design-system/moments";
import { buttonVariants } from "@zoonk/ui/components/button";
import { type Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import Link from "next/link";
import { DocHeader, DocRules, DocSection, Specimen, renderCode } from "../_components/doc";
import { MotionSpecimen } from "../_components/motion-specimen";
import {
  MissionDoneSpecimen,
  MockEndSpecimen,
  ReachedSpecimen,
  TaskEndSpecimen,
} from "./celebration-specimens";
import { CeremonySpecimen } from "./ceremony-specimen";
import { MissionsSpecimen } from "./missions-specimen";

export const metadata: Metadata = { title: "Special moments" };

const SHOWDOWNS = [
  { href: "/kit?piece=duel&state=near-win", label: "Play a win" },
  { href: "/kit?piece=duel&state=near-loss", label: "Play a loss" },
] as const;

/** The showdown fills a screen, so it plays in the kit, one answer from each ending. */
function ShowdownSpecimen() {
  return (
    <div className="flex flex-wrap gap-2">
      {SHOWDOWNS.map((showdown) => (
        <Link
          className={buttonVariants({ variant: "outline" })}
          href={showdown.href}
          key={showdown.href}
        >
          {showdown.label}
        </Link>
      ))}
    </div>
  );
}

const SPECIMENS: Record<string, { Example: () => React.ReactNode; replays: boolean }> = {
  ceremony: { Example: CeremonySpecimen, replays: false },
  challenge: { Example: ShowdownSpecimen, replays: false },
  mission: { Example: MissionDoneSpecimen, replays: true },
  missions: { Example: MissionsSpecimen, replays: true },
  mock: { Example: MockEndSpecimen, replays: true },
  reached: { Example: ReachedSpecimen, replays: true },
  "task-end": { Example: TaskEndSpecimen, replays: true },
};

function MomentSpecimen({ id }: { id: string }) {
  const specimen = SPECIMENS[id];

  if (!specimen) {
    return null;
  }

  const { Example, replays } = specimen;
  const Frame = replays ? MotionSpecimen : Specimen;

  return (
    <Frame>
      <Example />
    </Frame>
  );
}

export default function MomentsPage() {
  return (
    <NextIntlClientProvider>
      <DocHeader title="Special moments">
        The celebrations: a few earned moments, warmer and bolder than the rest of the app, which
        stays quiet so they stand out. They are one family, built the same way, and the exception,
        never the rule.
      </DocHeader>

      <DocSection title="Rules">
        <DocRules rules={MOMENT_RULES} />
      </DocSection>

      {MOMENTS.map((moment) => (
        <DocSection id={moment.id} intro={moment.summary} key={moment.id} title={moment.title}>
          <MomentSpecimen id={moment.id} />
          <p className="text-muted-foreground text-sm">Where: {renderCode(moment.where)}</p>
        </DocSection>
      ))}
    </NextIntlClientProvider>
  );
}
