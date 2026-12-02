import { CHARACTER_RULES } from "@/design-system/characters";
import {
  CELEBRATION_LADDER,
  CHOREOGRAPHY_RULES,
  MOTION_DURATIONS,
  MOTION_EASINGS,
  MOTION_PATTERNS,
  MOTION_TIERS,
  type MotionPattern,
  type MotionToken,
  NEVER_RULES,
  PERFORMANCE_RULES,
} from "@/design-system/motion";
import { SURFACE_CLASS } from "@zoonk/learn/_components/surface";
import { type MotionDuration, type MotionEasing } from "@zoonk/ui/lib/motion";
import { cn } from "@zoonk/ui/lib/utils";
import { type Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import {
  DOC_TABLE_HEAD,
  DOC_TABLE_ROW,
  DOC_THREE_COLUMNS,
  DocHeader,
  DocRules,
  DocSection,
  renderCode,
} from "../_components/doc";
import { MotionSpecimen } from "../_components/motion-specimen";
import { BurstDemo, CountDemo, FillDemo, SettleDemo } from "./_components/celebration-demos";
import { MarkDemo, RiseDemo } from "./_components/check-demos";
import { EasingCurve } from "./_components/easing-curve";
import { PressDemo, StateDemo } from "./_components/feedback-demos";
import { MotionPreview } from "./_components/motion-preview";
import { StoryBeatDemo } from "./_components/story-beat-demo";
import { TokenValue } from "./_components/token-value";

export const metadata: Metadata = { title: "Motion" };

const DEMOS: Record<string, () => React.ReactNode> = {
  burst: BurstDemo,
  count: CountDemo,
  fill: FillDemo,
  mark: MarkDemo,
  press: PressDemo,
  rise: RiseDemo,
  settle: SettleDemo,
  state: StateDemo,
};

const EASING_DURATION: Record<string, { duration: MotionDuration; easing: MotionEasing }> = {
  "--ease-accelerate": { duration: "pop", easing: "accelerate" },
  "--ease-follow": { duration: "fill", easing: "follow" },
  "--ease-out": { duration: "fill", easing: "out" },
  "--ease-spring": { duration: "settle", easing: "spring" },
  "--ease-swing": { duration: "settle", easing: "swing" },
};

function TokenRow({ token, value }: { token: MotionToken; value: React.ReactNode }) {
  return (
    <div className={cn(DOC_TABLE_ROW, DOC_THREE_COLUMNS)} role="row">
      <div className="flex flex-col gap-1" role="rowheader">
        <span className="font-medium">{token.name}</span>
        <code className="font-mono text-xs">{token.utility}</code>
        {value}
      </div>
      <p role="cell">{renderCode(token.use)}</p>
      <p className="text-muted-foreground" role="cell">
        {renderCode(token.reduced)}
      </p>
    </div>
  );
}

function TokenTable({ children }: React.PropsWithChildren) {
  return (
    <div className="flex flex-col" role="table">
      <div className={cn(DOC_TABLE_HEAD, DOC_THREE_COLUMNS)} role="row">
        <span role="columnheader">Token</span>
        <span role="columnheader">What it&apos;s for</span>
        <span role="columnheader">With reduced motion</span>
      </div>
      {children}
    </div>
  );
}

function PatternFacts({ pattern }: { pattern: MotionPattern }) {
  const facts = [
    { label: "How", text: pattern.how },
    { label: "Reduced motion", text: pattern.reduced },
    { label: "Where", text: pattern.where },
  ];

  return (
    <dl className="max-w-column grid gap-x-6 gap-y-1.5 text-sm leading-5.5 lg:grid-cols-[14rem_minmax(0,1fr)]">
      {facts.map((fact) => (
        <div className="contents" key={fact.label}>
          <dt className="text-muted-foreground">{fact.label}</dt>
          <dd>{renderCode(fact.text)}</dd>
        </div>
      ))}
    </dl>
  );
}

function LadderTable() {
  return (
    <div className="flex flex-col" role="table">
      <div className={cn(DOC_TABLE_HEAD, DOC_THREE_COLUMNS)} role="row">
        <span role="columnheader">Moment</span>
        <span role="columnheader">How often</span>
        <span role="columnheader">How it moves</span>
      </div>
      {CELEBRATION_LADDER.map((step) => (
        <div className={cn(DOC_TABLE_ROW, DOC_THREE_COLUMNS)} key={step.moment} role="row">
          <span className="font-medium" role="rowheader">
            {step.moment}
          </span>
          <span className="text-muted-foreground" role="cell">
            {step.often}
          </span>
          <span role="cell">{step.how}</span>
        </div>
      ))}
    </div>
  );
}

function Tiers() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {MOTION_TIERS.map((tier) => (
        <section className={cn(SURFACE_CLASS, "flex flex-col gap-3 p-5")} key={tier.id}>
          <h3 className="font-semibold">{tier.title}</h3>
          <p className="text-muted-foreground text-sm leading-5.5">{tier.summary}</p>
          <DocRules rules={tier.rules} />
        </section>
      ))}
    </div>
  );
}

export default function MotionPage() {
  return (
    <>
      <DocHeader title="Motion">
        Zoonk stays still, so the few things that move mean something. Everyday screens never
        animate their content in; feedback answers an action in a moment and never overshoots; a
        finished task tells its story one screen at a time, each playing one beat, once, and only
        the rare ones burst. The buddy and the Trickster react with their parts where something
        happened, and hold still everywhere else. How to apply it: the `zoonk-motion` skill.
      </DocHeader>

      <MotionPreview>
        <DocSection title="When things move">
          <Tiers />
        </DocSection>

        <DocSection
          intro="A celebration's size follows how often it comes, so it still feels good the hundredth time."
          title="Louder as it's rarer"
        >
          <LadderTable />
        </DocSection>

        <DocSection
          intro="Values from `globals.css`, as this page resolves them (flip the switch to see the reduced ones). Every Tailwind transition takes the quick time and the ease-out by default."
          title="Durations"
        >
          <TokenTable>
            {MOTION_DURATIONS.map((token) => (
              <TokenRow
                key={token.cssVariable}
                token={token}
                value={<TokenValue variable={token.cssVariable} />}
              />
            ))}
          </TokenTable>
        </DocSection>

        <DocSection
          intro="Each curve as the browser runs it; the dashed line is the end value, so the spring's overshoot shows."
          title="Easings"
        >
          <TokenTable>
            {MOTION_EASINGS.map((token) => {
              const curve = EASING_DURATION[token.cssVariable];

              return (
                <TokenRow
                  key={token.cssVariable}
                  token={token}
                  value={curve && <EasingCurve {...curve} />}
                />
              );
            })}
          </TokenTable>
        </DocSection>

        {MOTION_PATTERNS.map((pattern) => {
          const Demo = DEMOS[pattern.id];

          return (
            <DocSection
              id={pattern.id}
              intro={`“${pattern.communicates}”`}
              key={pattern.id}
              title={pattern.title}
            >
              {Demo && (
                <MotionSpecimen>
                  <Demo />
                </MotionSpecimen>
              )}
              <PatternFacts pattern={pattern} />
            </DocSection>
          );
        })}

        <DocSection
          intro="Done, the first screen of a lesson's story: Brain Power counts up as the answers' marks fill. The whole story, one screen for each thing earned: `/kit/show?piece=stage&state=story`."
          title="A story's beat, in order"
        >
          <MotionSpecimen>
            <NextIntlClientProvider>
              <StoryBeatDemo />
            </NextIntlClientProvider>
          </MotionSpecimen>
          <DocRules rules={CHOREOGRAPHY_RULES} />
        </DocSection>

        <DocSection
          intro="The buddy and the Trickster are characters, not objects: they show a feeling with their face and body, never by moving as one block. Their parts, expressions, acts and timing, acting live: `/design/characters`."
          title="Characters"
        >
          <DocRules rules={CHARACTER_RULES} />
        </DocSection>

        <DocSection title="Never">
          <DocRules rules={NEVER_RULES} />
        </DocSection>

        <DocSection title="Fast on every phone">
          <DocRules rules={PERFORMANCE_RULES} />
        </DocSection>
      </MotionPreview>
    </>
  );
}
