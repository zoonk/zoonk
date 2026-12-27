import { Play, Scene } from "@zoonk/ui/components/poster";
import { Field, Headline, type Tone, em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { PaintMixer } from "./paint-mixer";
import { Piece } from "./pieces";

/** What a lesson is, shown by one that works and by screens of others: a small child's, geography and science. */
export async function LessonIdea({ children, tone }: { children?: React.ReactNode; tone: Tone }) {
  const t = await getExtracted();

  return (
    <Field tone={tone}>
      <div className="st-wrap st-room-top">
        <Headline>
          {t.rich({
            description:
              "Over a lesson the visitor can try and pictures of others: students do things in a lesson, and no lesson is a video. <em> marks the part on its own line.",
            message: "Lessons students do, <em>not just watch.</em>",
            values: { em },
          })}
        </Headline>
        <p className="st-lead">
          {t({
            description:
              "Under “Lessons students do, not just watch.”, over a lesson with a slider the visitor can move.",
            message:
              "They move things, test, draw and answer, and see why right away. Go on, try this one.",
          })}
        </p>
        {children}
      </div>
      <Scene height={700} phone={1010} width={1440}>
        <Play
          at={[120, 70, 530, -2]}
          phone={[16, 30, 358, -1.5]}
          title={t({
            description:
              "The task of a lesson the visitor can try: two mixes of blue and yellow paint, a small one and a bigger one with a slider that adds yellow.",
            message: "Add yellow until it’s the same green.",
          })}
        >
          <PaintMixer
            words={{
              add: t("Cups of yellow"),
              asked: t("The small mix: 2 cups of blue and 3 of yellow"),
              mixed: t("Your mix: 8 cups of blue, and the yellow you add"),
              right: t({
                description: "Why the visitor's mix of paint is right, in one line of a lesson.",
                message: "8 is four times 2, so it takes four times 3: 12 cups.",
              }),
            }}
          />
        </Play>
        <Piece
          alt={t({
            description: "Describes a picture for people who can't see it.",
            message:
              "A lesson for a child who doesn’t read yet: a voice asks, and they tap a picture.",
          })}
          at={[680, 60, 252, -4]}
          name="lessonHeard"
          phone={[14, 470, 196, -4]}
        />
        <Piece
          alt={t({
            description: "Describes a picture for people who can't see it.",
            message: "A geography lesson where a student finds Brazil on a map.",
          })}
          at={[888, 0, 252, 1]}
          layer={3}
          name="lessonMap"
          phone={null}
        />
        <Piece
          alt={t({
            description: "Describes a picture for people who can't see it.",
            message: "A science lesson where a student tests which rod is charged.",
          })}
          at={[1096, 70, 252, 5]}
          layer={4}
          name="lessonRods"
          phone={[182, 540, 196, 4]}
        />
      </Scene>
    </Field>
  );
}
