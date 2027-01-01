"use client";

import { type seeColleaguePart } from "@zoonk/core/practice/play-colleague";
import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { Checklist } from "@zoonk/learn/_components/checklist";
import { getGround } from "@zoonk/learn/_components/ground";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { cn } from "@zoonk/ui/lib/utils";
import { getFirstName } from "@zoonk/utils/first-name";
import { EyeOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { underBarOf } from "./face-header";
import { QuietLine, TheirWords } from "./practice-parts";
import { ScriptHead } from "./script-head";

export type Part = Pick<
  z.output<typeof seeColleaguePart.output>,
  "cues" | "hides" | "limit" | "opening" | "person" | "wants"
>;

type Place = { exitHref: string; footer: React.ReactNode; partner?: string | null };

export function PartFacts({ hides, limit, wants }: Pick<Part, "hides" | "limit" | "wants">) {
  const t = useExtracted();
  const { className, style } = getGround("neutral");

  const facts = [
    {
      sticker: "heart shape",
      title: t({
        description: "Label over what the invented person wants. “You” is whoever plays her.",
        message: "You want",
      }),
      words: wants,
    },
    {
      sticker: "puzzle piece",
      title: t({
        description:
          "Label over the invented person's secret. “You” plays her, and “they” is the colleague who answers.",
        message: "You say it only if they ask",
      }),
      words: hides,
    },
    {
      sticker: "hand",
      title: t({
        description:
          "Label over the least the invented person accepts. “You” is whoever plays her.",
        message: "You never say your limit",
      }),
      words: limit,
    },
  ] as const;

  return (
    <dl className="flex flex-col gap-3">
      {facts.map(({ sticker, title, words }) => (
        <div
          className={cn("flex flex-col gap-2 rounded-xl p-4", className)}
          key={sticker}
          style={style}
        >
          <dt>
            <ScriptHead sticker={sticker} title={title} />
          </dt>
          <dd className="text-pretty">{words}</dd>
        </div>
      ))}
    </dl>
  );
}

export function OtherPersonPart({
  exitHref,
  footer,
  partner,
  part: { cues, hides, limit, opening, person, wants },
}: Place & { part: Part }) {
  const t = useExtracted();
  const name = getFirstName(person.name);

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={footer}
      under={underBarOf(
        person,
        t({
          description:
            "Over the page of whoever plays the invented person. {name} is the invented person somebody practices with, such as Diane.",
          message: "You’re {name}",
          values: { name },
        }),
      )}
    >
      <QuietLine icon={<EyeOffIcon aria-hidden="true" />}>
        {partner
          ? t({
              description:
                "Tells whoever plays the invented person to keep this page from their colleague. {name} is that colleague.",
              message: "Don’t show {name}",
              values: { name: getFirstName(partner) },
            })
          : t("Don’t show this to your colleague")}
      </QuietLine>
      <TheirWords words={opening} />
      <PartFacts hides={hides} limit={limit} wants={wants} />
      <ListGroup as="ul">
        {cues.map(({ moment, reply }) => (
          <li key={moment}>
            <ListRow>
              <ListRowContent>
                <ListRowTitle>{moment}</ListRowTitle>
                <ListRowDescription>{reply}</ListRowDescription>
              </ListRowContent>
            </ListRow>
          </li>
        ))}
      </ListGroup>
    </TaskFrame>
  );
}

/** What they tick together is kept nowhere. */
export function AnswererPart({
  exitHref,
  footer,
  partner,
  practice: { goals, offer, person, story },
}: Place & { practice: Pick<SeenPractice, "goals" | "offer" | "person" | "story"> }) {
  const t = useExtracted();
  const name = getFirstName(person.name);
  const colleague = partner && getFirstName(partner);

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={footer}
      under={underBarOf(
        person,
        colleague
          ? t({
              description:
                "A colleague plays the invented person. {colleague} is the colleague and {name} the invented person, as in “Omar plays Diane”.",
              message: "{colleague} plays {name}",
              values: { colleague, name },
            })
          : t({
              description:
                "Over a practice two colleagues do together, before the other one joined. {name} is the invented person somebody practices with, such as Diane.",
              message: "Your colleague plays {name}",
              values: { name },
            }),
      )}
    >
      <p className="text-reading leading-relaxed">
        {story} {offer}
      </p>
      <Checklist
        items={goals}
        label={(goal) => goal}
        title={t({
          description:
            "Title over three things a practice should have, which two colleagues mark after it.",
          message: "Tick these together",
        })}
      />
    </TaskFrame>
  );
}
