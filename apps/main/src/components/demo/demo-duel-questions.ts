import "server-only";
import { getExtracted } from "next-intl/server";

type Question = { options: [string, string, string]; question: string; right: number };

/** The fight's first questions, on light as a wave. */
async function getLightQuestions(): Promise<Question[]> {
  const t = await getExtracted("marketing");

  return [
    {
      options: [
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "It spreads out like a wave",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "It always travels in a straight line",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "It can’t pass through two slits",
        }),
      ],
      question: t({
        description:
          "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
        message: "What did the double-slit experiment show about light?",
      }),
      right: 0,
    },
    {
      options: [
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "A kind of electron",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "A packet of light’s energy",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "A wave of sound",
        }),
      ],
      question: t({
        description:
          "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
        message: "What is a photon?",
      }),
      right: 1,
    },
    {
      options: [
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "The electron splits in two",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "Nothing changes",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "The wave pattern disappears",
        }),
      ],
      question: t({
        description:
          "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
        message: "What happens when you watch which slit each electron goes through?",
      }),
      right: 2,
    },
  ];
}

/** The rest of the fight, on light's energy and the particles that also act as waves. */
async function getQuantumQuestions(): Promise<Question[]> {
  const t = await getExtracted("marketing");

  return [
    {
      options: [
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "Its frequency",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "How bright the light is",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "How far it has traveled",
        }),
      ],
      question: t({
        description:
          "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
        message: "What does a photon’s energy depend on?",
      }),
      right: 0,
    },
    {
      options: [
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "Brighter light frees faster electrons",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "Light’s energy arrives in packets",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "Metals give off light when cold",
        }),
      ],
      question: t({
        description:
          "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
        message: "What did the photoelectric effect show?",
      }),
      right: 1,
    },
    {
      options: [
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "Every measurement is a little wrong",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "Particles stop moving when measured",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "Position and momentum can’t both be known exactly",
        }),
      ],
      question: t({
        description:
          "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
        message: "What does the uncertainty principle say?",
      }),
      right: 2,
    },
    {
      options: [
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "An electron",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "Nothing but light",
        }),
        t({
          description:
            "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
          message: "Only sound",
        }),
      ],
      question: t({
        description:
          "An example challenge question on a public page, about light and quantum physics, for a visitor to try.",
        message: "Which of these also behaves like a wave?",
      }),
      right: 0,
    },
  ];
}

export async function getDuelQuestions(): Promise<Question[]> {
  const [light, quantum] = await Promise.all([getLightQuestions(), getQuantumQuestions()]);
  return [...light, ...quantum];
}
