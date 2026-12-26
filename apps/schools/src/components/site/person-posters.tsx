import { type SitePath } from "@/lib/alternates";
import { type PieceName } from "@/lib/pieces";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { PosterBody, PosterWall, posterProps } from "@zoonk/ui/components/poster";
import { Field, em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { Piece } from "./pieces";

type PersonPath = Extract<SitePath, `/features/${string}`>;

/** A poster for each person in a school, each opening its page; a person's own page leaves theirs out. */
export async function PersonPosters({ except }: { except?: PersonPath }) {
  const t = await getExtracted();

  const people = [
    {
      href: "/features/teachers",
      name: "plan",
      title: t.rich({
        description:
          "On a poster that opens the teachers' page. <em> marks the part on its own line.",
        message: "Teachers <em>plan in minutes</em>",
        values: { em },
      }),
      tone: "sky",
    },
    {
      href: "/features/students",
      name: "student",
      title: t.rich({
        description:
          "On a poster that opens the students' page. <em> marks the part on its own line.",
        message: "Students <em>know what’s next</em>",
        values: { em },
      }),
      tone: "blue",
    },
    {
      href: "/features/families",
      name: "family",
      title: t.rich({
        description:
          "On a poster that opens the families' page. <em> marks the part on its own line.",
        message: "Families <em>hear what matters</em>",
        values: { em },
      }),
      tone: "mint",
    },
    {
      href: "/features/principals",
      name: "ask",
      title: t.rich({
        description:
          "On a poster that opens the principals' page. <em> marks the part on its own line.",
        message: "Principals <em>see who needs them</em>",
        values: { em },
      }),
      tone: "violet",
    },
  ] as const satisfies readonly {
    href: PersonPath;
    name: PieceName;
    title: React.ReactNode;
    tone: Parameters<typeof posterProps>[0]["tone"];
  }[];

  const shown = people.filter(({ href }) => href !== except);
  const isWhole = shown.length === people.length;
  const [span, width, left] = isWhole ? ([6, 590, 135] as const) : ([4, 387, 44] as const);

  return (
    <Field tone="paper">
      <div className="st-wrap st-room">
        <PosterWall>
          {shown.map(({ href, name, title, tone }) => (
            <Link href={href} key={href} {...posterProps({ height: 520, span, tone, width })}>
              <PosterBody height={520} size="goal" title={title} width={width}>
                <Piece at={[left, 170, isWhole ? 320 : 300]} name={name} phone={[30, 150, 290]} />
              </PosterBody>
            </Link>
          ))}
        </PosterWall>
      </div>
    </Field>
  );
}
