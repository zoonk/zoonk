"use client";

import { getFirstName } from "@/lib/first-name";
import { type seeColleaguePart } from "@zoonk/core/practice/play-colleague";
import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { Checklist } from "@zoonk/learn/_components/checklist";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { useExtracted } from "next-intl";
import { type z } from "zod";

/** What whoever plays the other person gets. */
export type Part = Pick<
  z.output<typeof seeColleaguePart.output>,
  "cues" | "hides" | "limit" | "name" | "title" | "wants"
>;

type Place = { exitHref: string; footer: React.ReactNode; partner?: string | null };

/** What whoever plays the other person has to know: what they want, what they hide and what they accept. */
export function PartFacts({ hides, limit, wants }: Pick<Part, "hides" | "limit" | "wants">) {
  const t = useExtracted();

  return (
    <dl className="flex flex-col gap-4">
      <div>
        <dt className="text-muted-foreground text-sm">
          {t({
            description: "Label over what the invented person wants. “You” is whoever plays her.",
            message: "You want",
          })}
        </dt>
        <dd>{wants}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground text-sm">
          {t({
            description:
              "Label over the invented person's secret. “You” plays her, and “they” is the colleague who answers.",
            message: "You say it only if they ask",
          })}
        </dt>
        <dd>{hides}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground text-sm">
          {t({
            description:
              "Label over the least the invented person accepts. “You” is whoever plays her.",
            message: "You never say your limit",
          })}
        </dt>
        <dd>{limit}</dd>
      </div>
    </dl>
  );
}

/** For whoever is the other person: what they want, what they hide and what to say when. */
export function OtherPersonPart({
  exitHref,
  footer,
  partner,
  part: { cues, hides, limit, name, title, wants },
}: Place & { part: Part }) {
  const t = useExtracted();
  const first = getFirstName(name);

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={footer}
      headerTitle={t({
        description:
          "Over the page of whoever plays the invented person. {name} is the invented person somebody practices with, such as Diane.",
        message: "You’re {name}",
        values: { name: first },
      })}
    >
      <header className="flex flex-col gap-3">
        <Eyebrow>
          {partner
            ? t({
                description:
                  "Tells whoever plays the invented person to keep this page from their colleague. {name} is that colleague.",
                message: "Don’t show {name}",
                values: { name: getFirstName(partner) },
              })
            : t("Don’t show this to your colleague")}
        </Eyebrow>
        <h1 className="text-title text-balance">{title}</h1>
      </header>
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

/** For whoever answers. What they tick together is kept nowhere. */
export function AnswererPart({
  exitHref,
  footer,
  partner,
  practice: { goals, offer, person, story, title },
}: Place & {
  practice: Pick<SeenPractice, "goals" | "offer" | "story" | "title"> & {
    person: { name: string };
  };
}) {
  const t = useExtracted();
  const name = getFirstName(person.name);
  const colleague = partner && getFirstName(partner);

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={footer}
      headerTitle={
        colleague
          ? t({
              description: "Over a practice two colleagues do together. {name} is the colleague.",
              message: "With {name}",
              values: { name: colleague },
            })
          : t({
              description:
                "Over a practice two colleagues do together, before the other one joined. {name} is the invented person somebody practices with, such as Diane.",
              message: "Your colleague plays {name}",
              values: { name },
            })
      }
    >
      <header className="flex flex-col gap-3">
        {colleague && (
          <Eyebrow>
            {t({
              description:
                "A colleague plays the invented person. {colleague} is the colleague and {name} the invented person, as in “Omar plays Diane”.",
              message: "{colleague} plays {name}",
              values: { colleague, name },
            })}
          </Eyebrow>
        )}
        <h1 className="text-title text-balance">{title}</h1>
      </header>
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
