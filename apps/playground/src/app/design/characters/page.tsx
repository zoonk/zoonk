import {
  BUDDY_EXPRESSIONS,
  BUDDY_GLASSES,
  BUDDY_KINDS,
  CHARACTER_IDLE_RULES,
  CHARACTER_LIGHT_RULES,
  CHARACTER_MOMENTS,
  CHARACTER_PARTS,
  CHARACTER_RULES,
  CHARACTER_SIZE_RULES,
  CHARACTER_TIMING_RULES,
  TRICKSTER_EXPRESSIONS,
} from "@/design-system/characters";
import { Buddy } from "@zoonk/ui/components/buddy";
import { BuddyGlassesArt } from "@zoonk/ui/components/buddy-glasses-art";
import { ChallengeMedal, type MedalTier } from "@zoonk/ui/components/challenge-medal";
import { Trickster } from "@zoonk/ui/components/trickster";
import { cn } from "@zoonk/ui/lib/utils";
import { type Metadata } from "next";
import {
  DOC_TABLE_HEAD,
  DOC_TABLE_ROW,
  DocHeader,
  DocRules,
  DocSection,
  renderCode,
} from "../_components/doc";
import { ActsTable } from "./_components/acts-table";
import { BuddyStage } from "./_components/buddy-stage";
import { SPECIMEN_ENERGY, SizeSpecimen } from "./_components/size-specimen";
import { TricksterStage } from "./_components/trickster-stage";

export const metadata: Metadata = { title: "Characters" };

const ENERGY_STATES = [
  { energy: 12, label: "Napping, 12%", studiedToday: false },
  { energy: 55, label: "Awake, 55%", studiedToday: true },
  { energy: 95, label: "Glowing, 95%", studiedToday: true },
] as const;

function Cell({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <figure className="flex flex-col items-center gap-1 text-center">
      {children}
      <figcaption className="text-xs font-medium">{label}</figcaption>
    </figure>
  );
}

const GRID = "grid grid-cols-4 gap-x-3 gap-y-4 sm:grid-cols-8";

function ExpressionGrid() {
  return (
    <div className="flex flex-col gap-6">
      {BUDDY_KINDS.map(({ kind, name }) => (
        <div className="flex flex-col gap-2" key={kind}>
          <p className="text-muted-foreground text-xs font-medium">{name}</p>
          <div className={GRID}>
            {BUDDY_EXPRESSIONS.map((expression) => (
              <Cell key={expression.name} label={expression.label}>
                <Buddy
                  beltColor="orange"
                  className="h-23"
                  energy={SPECIMEN_ENERGY}
                  expression={expression.name}
                  kind={kind}
                  studiedToday
                />
              </Cell>
            ))}
          </div>
        </div>
      ))}

      <div className="flex flex-col gap-2">
        <p className="text-muted-foreground text-xs font-medium">The Trickster</p>
        <div className={GRID}>
          {TRICKSTER_EXPRESSIONS.map((expression) => (
            <Cell key={expression.name} label={expression.label}>
              <Trickster className="size-20" expression={expression.name} />
            </Cell>
          ))}
        </div>
      </div>
    </div>
  );
}

function EnergyGrid() {
  return (
    <div className={GRID}>
      {BUDDY_KINDS.map(({ kind, name }) => (
        <div className="flex flex-col gap-2" key={kind}>
          <p className="text-muted-foreground text-center text-xs font-medium">{name}</p>
          <div className="flex flex-col gap-3">
            {ENERGY_STATES.map((state) => (
              <Cell key={state.energy} label={state.label}>
                <Buddy
                  beltColor="orange"
                  className="h-23"
                  energy={state.energy}
                  kind={kind}
                  studiedToday={state.studiedToday}
                />
              </Cell>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const MEDAL_TIERS: readonly MedalTier[] = ["bronze", "silver", "gold"];

const MEDAL_SIZES = ["size-4", "size-5", "size-11", "size-24"] as const;

function GlassesGrid() {
  return (
    <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
      {BUDDY_GLASSES.map((pair) => (
        <Cell key={pair.value} label={pair.label}>
          <div className="flex w-full flex-col gap-2">
            <div className="bg-muted flex aspect-square items-center justify-center rounded-xl">
              <BuddyGlassesArt className="w-3/4" glasses={pair.value} />
            </div>
            <div className="text-muted-foreground flex aspect-square items-center justify-center rounded-xl border border-dashed">
              <BuddyGlassesArt className="w-3/4" glasses={pair.value} tone="outline" />
            </div>
          </div>
        </Cell>
      ))}
    </div>
  );
}

function MedalGrid() {
  return (
    <div className="flex flex-col gap-4">
      {(["color", "outline"] as const).map((tone) => (
        <div className="flex flex-wrap items-end gap-x-8 gap-y-4" key={tone}>
          {MEDAL_TIERS.map((tier) => (
            <Cell key={tier} label={tone === "color" ? tier : `${tier}, not yet`}>
              <div className="text-muted-foreground flex items-end gap-3">
                {MEDAL_SIZES.map((size) => (
                  <ChallengeMedal className={size} key={size} tier={tier} tone={tone} />
                ))}
              </div>
            </Cell>
          ))}
        </div>
      ))}
    </div>
  );
}

const MOMENT_COLUMNS = "lg:grid-cols-[14rem_minmax(0,1fr)_8rem_minmax(0,1.2fr)]";

function MomentsTable() {
  return (
    <div className="flex flex-col" role="table">
      <div className={cn(DOC_TABLE_HEAD, MOMENT_COLUMNS)} role="row">
        <span role="columnheader">Moment</span>
        <span role="columnheader">Who</span>
        <span role="columnheader">Act</span>
        <span role="columnheader">When in the moment</span>
      </div>
      {CHARACTER_MOMENTS.map((moment) => (
        <div
          className={cn(DOC_TABLE_ROW, MOMENT_COLUMNS)}
          key={`${moment.moment}-${moment.act}`}
          role="row"
        >
          <span className="font-medium" role="rowheader">
            {moment.moment}
          </span>
          <span className="text-muted-foreground" role="cell">
            {moment.character}
          </span>
          <span role="cell">{moment.act}</span>
          <span className="text-muted-foreground" role="cell">
            {moment.beat}
          </span>
        </div>
      ))}
    </div>
  );
}

const DEFINITION_COLUMNS = "lg:grid-cols-[14rem_minmax(0,1fr)]";

function Definitions({ items }: { items: readonly { term: string; text: string }[] }) {
  return (
    <dl className="flex flex-col">
      {items.map((item) => (
        <div className={cn(DOC_TABLE_ROW, DEFINITION_COLUMNS)} key={item.term}>
          <dt className="font-medium">{renderCode(item.term)}</dt>
          <dd className="text-muted-foreground">{renderCode(item.text)}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function CharactersPage() {
  return (
    <>
      <DocHeader title="Characters">
        How the buddy and the Trickster act: their parts move (eyes first, then the mouth, the head
        and the limbs, loose parts last), never the whole drawing at once. The rig is part of the
        real components, and every act here but Surprise, kept for a reveal, plays in the product,
        once, where something happened (Moments, below); everywhere else the characters hold still.
      </DocHeader>

      <DocSection
        intro="Each act plays from its own start, on every buddy, stage and pair of glasses: pick them above the buddy. Slow it to 10% to judge it frame by frame; with reduced motion an act only changes the face."
        title="Acting"
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <BuddyStage energy={SPECIMEN_ENERGY} />
          <TricksterStage />
        </div>
      </DocSection>

      <DocSection title="How characters act">
        <DocRules rules={CHARACTER_RULES} />
      </DocSection>

      <DocSection
        intro="Where a character reacts in the product, and when in the moment its act starts. A revisit draws the act's landing still."
        title="Moments"
      >
        <MomentsTable />
      </DocSection>

      <DocSection
        intro="Each act and its length at 24 frames a second. Where it plays: Moments, above."
        title="Acts"
      >
        <ActsTable />
      </DocSection>

      <DocSection
        intro="Every expression, still, as the server draws it: an act lands in one of these, so it never jumps."
        title="Expressions"
      >
        <ExpressionGrid />
        <Definitions
          items={[...BUDDY_EXPRESSIONS, ...TRICKSTER_EXPRESSIONS].map((expression) => ({
            term: `${expression.label} (\`${expression.name}\`)`,
            text: expression.says,
          }))}
        />
      </DocSection>

      <DocSection
        id="sizes"
        intro="A face when small, the whole body when large, and nothing cut by the picture's edge."
        title="Sizes"
      >
        <SizeSpecimen />
        <DocRules rules={CHARACTER_SIZE_RULES} />
      </DocSection>

      <DocSection
        intro="Each pair alone, as the collection shows it: earned in its colors, still to earn as the same frame in the text color. The fights won medal tells its tier by its rim first (bronze plain, silver two rings, gold scalloped), at 16, 20, 44 and 96px."
        title="Glasses and the medal"
      >
        <GlassesGrid />
        <MedalGrid />
      </DocSection>

      <DocSection
        intro="How each buddy looks at Energy's three faces, as the server draws it."
        title="Lights and Energy"
      >
        <DocRules rules={CHARACTER_LIGHT_RULES} />
        <EnergyGrid />
      </DocSection>

      <DocSection
        intro="The rig is the drawing's own groups: each part turns and stretches around its pivot, so the still drawing is unchanged."
        title="Parts"
      >
        <Definitions
          items={CHARACTER_PARTS.map((part) => ({ term: part.parts, text: part.moves }))}
        />
      </DocSection>

      <DocSection title="Idle">
        <DocRules rules={CHARACTER_IDLE_RULES} />
      </DocSection>

      <DocSection title="Timing">
        <DocRules rules={CHARACTER_TIMING_RULES} />
      </DocSection>
    </>
  );
}
