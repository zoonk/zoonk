import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { ResultsScene, SheetScene, showsCards } from "./paper-check";
import { Cast, Piece } from "./pieces";

export async function CodeIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "To a teacher: they type a code from their official curriculum and get everything for that class. <em> marks the part on its own line.",
        message: "Type the code. <em>Get the class.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Type the code. Get the class.”",
        message:
          "A lesson, something to do without screens, a worksheet and a quick check, all matched to your official curriculum.",
      })}
      scene={
        <Scene height={860} phone={640}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A curriculum code typed in the library, and what it finds.",
            })}
            at={[10, 60, 330, -4]}
            cut={410}
            name="library"
            phone={[16, 20, 230, -4]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A lesson, an activity, a worksheet and a quick check for that code.",
            })}
            at={[270, 190, 340, 3]}
            cut={640}
            layer={3}
            name="codeUs"
            phone={[140, 170, 235, 3]}
          />
        </Scene>
      }
      tone="paper"
    />
  );
}

export async function CardsIdea() {
  const [t, hasCards] = await Promise.all([getExtracted(), showsCards()]);

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "A class can answer questions together without any device of its own. <em> marks the part on its own line.",
        message: "No tablets? <em>No problem.</em>",
        values: { em },
      })}
      lead={
        hasCards
          ? t({
              description: "Under “No tablets? No problem.”",
              message:
                "Every student holds up a paper card. One phone reads the whole class, so everyone answers, not only the loudest.",
            })
          : t({
              description: "Under “No tablets? No problem.”, where a class answers on paper",
              message:
                "Every student answers on a sheet. One phone reads the whole pile, so you know what everyone thinks, not only the loudest.",
            })
      }
      scene={
        hasCards ? (
          <Scene height={860} phone={620}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "A phone reading the paper cards a class holds up.",
              })}
              at={[60, 60, 370, 4]}
              name="cards"
              phone={[60, 20, 260, 4]}
            />
            <Cast at={[438, 560, 180, 6]} layer={4} name="zu-wow" phone={[-18, 520, 82, -6]} />
          </Scene>
        ) : (
          <SheetScene />
        )
      }
      tone="sky"
    />
  );
}

export async function AttendanceIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "Taking attendance: the teacher taps only the students who aren't there. <em> marks the part on its own line.",
        message: "Tap who’s missing. <em>Done.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Tap who’s missing. Done.”",
        message:
          "Everyone starts as here. The family of a student who isn’t gets a message, and answers with a tap.",
      })}
      scene={
        <Scene height={880} phone={640}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "Taking attendance by tapping who is missing.",
            })}
            at={[0, 70, 340, -5]}
            cut={645}
            name="attendance"
            phone={[14, 20, 220, -5]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "What the family sees: what happened, with three answers to tap.",
            })}
            at={[290, 250, 320, 4]}
            cut={485}
            layer={3}
            name="absence"
            phone={[158, 230, 215, 4]}
          />
        </Scene>
      }
      tone="peach"
    />
  );
}

export async function PaperIdea() {
  const [t, hasCards] = await Promise.all([getExtracted(), showsCards()]);

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "A teacher prints a test, students answer on paper, and a phone marks it. <em> marks the part on its own line.",
        message: "Test on paper. <em>Grade by phone.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Test on paper. Grade by phone.”",
        message:
          "Print the test with each student’s name on it. Point your phone at the pile and see what to teach again.",
      })}
      scene={
        hasCards ? (
          <Scene height={880} phone={640}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "A phone reading a paper test.",
              })}
              at={[0, 80, 330, -5]}
              name="paper"
              phone={[14, 20, 220, -5]}
            />
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "The test’s results, with the question to teach again first.",
              })}
              at={[280, 200, 330, 4]}
              cut={652}
              layer={3}
              name="results"
              phone={[156, 180, 215, 4]}
            />
          </Scene>
        ) : (
          <ResultsScene />
        )
      }
      tone="violet"
    />
  );
}

export async function ReportsIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "The comments a teacher writes on every student's report are drafted for them. <em> marks the part on its own line.",
        message: "Thirty reports. <em>Already drafted.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Thirty reports. Already drafted.”",
        message:
          "Each comment is drafted from the student’s own work. You read it, change what you want and sign it off.",
      })}
      scene={
        <Scene height={780} phone={540}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A report comment ready to read, with the work it came from.",
            })}
            at={[90, 60, 380, -4]}
            cut={645}
            name="comment"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
      tone="paper"
    />
  );
}
