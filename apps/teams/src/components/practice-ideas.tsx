import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { useExtracted } from "next-intl";
import { Piece } from "./pieces";

export function MomentIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "On the page about practice calls: after a call, people return to the point where it went wrong. <em> marks the part on its own line.",
        message: "Go back <em>to the moment.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Go back to the moment.”",
        message:
          "It opens on how the call ended, the moment that turned it and one thing to try. Then the phone rings again, right there.",
      })}
      scene={
        <Scene height={820} phone={560}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "Diane hung up, and the moment that made her.",
            })}
            at={[90, 60, 390, -4]}
            cut={610}
            name="callEnded"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
      tone="paper"
    />
  );
}

export function SalesIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "On the page about practice calls: a salesperson lowers a price nobody asked them to lower. <em> marks the part on its own line.",
        message: "The discount <em>nobody asked for.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “The discount nobody asked for.”",
        message:
          "Helen didn’t say no. The price fell $3,000 anyway. At the end they see that moment, one thing to try and a short lesson about it, if they want one.",
      })}
      scene={
        <Scene height={860} phone={620}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A practice call with a hotel that wants a discount.",
            })}
            at={[0, 70, 330, -5]}
            name="salesCall"
            phone={[14, 20, 220, -5]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "The deal closed, and the discount nobody asked for.",
            })}
            at={[280, 200, 330, 4]}
            cut={612}
            layer={3}
            name="salesEnd"
            phone={[156, 180, 215, 4]}
          />
        </Scene>
      }
      tone="mint"
    />
  );
}

export function CustomerIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "On the page about practice calls: a company writes who calls and what a good answer is. <em> marks the part on its own line.",
        message: "Your customers. <em>Your answers.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Your customers. Your answers.”",
        message:
          "Say who’s calling and what they want. We write what they hide, when they get angrier and what a good answer looks like. You can change every word.",
      })}
      scene={
        <Scene height={820} phone={560}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A customer, written on one page.",
            })}
            at={[110, 60, 380, 4]}
            cut={590}
            name="situation"
            phone={[50, 20, 290, 4]}
          />
        </Scene>
      }
      tone="peach"
    />
  );
}

export function TomorrowIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "On the page about practice calls: a person practices a real conversation they have to have soon. <em> marks the part on its own line.",
        message: "Bring <em>tomorrow’s talk.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Bring tomorrow’s talk.”",
        message:
          "Type the conversation you’re worried about. In a minute you’re having it, and it’s only yours.",
      })}
      scene={
        <Scene height={820} phone={560}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "Preparing to tell someone they didn’t get the job.",
            })}
            at={[90, 60, 390, -4]}
            cut={610}
            name="ownSituation"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
      tone="sky"
    />
  );
}

export function ColleagueIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "On the page about practice calls: two people at work practice together, one playing the customer. <em> marks the part on its own line.",
        message: "Or do it <em>with a colleague.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Or do it with a colleague.”",
        message:
          "One of you plays the customer and gets her secrets. The other answers. It takes five minutes and two phones.",
      })}
      scene={
        <Scene height={860} phone={620}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "What the person playing the customer sees.",
            })}
            at={[0, 70, 330, -5]}
            cut={505}
            name="colleaguePlays"
            phone={[14, 20, 220, -5]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "What the person answering sees.",
            })}
            at={[280, 200, 330, 4]}
            cut={445}
            layer={3}
            name="colleagueAnswers"
            phone={[156, 180, 215, 4]}
          />
        </Scene>
      }
      tone="violet"
    />
  );
}
