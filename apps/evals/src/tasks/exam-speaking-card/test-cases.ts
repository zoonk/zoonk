import { type TestCase } from "@/lib/types";
import { type GenerateExamSpeakingCardParams } from "@zoonk/ai/tasks/language/exam-speaking-card";
import { type SpeakingExam } from "@zoonk/ai/tasks/language/exam-speaking-exams";
import {
  getSpeakingFormat,
  getSpeakingTask,
} from "@zoonk/core/language/exam-speaking/speaking-formats";
import { type CefrLevel } from "@zoonk/utils/cefr";

export type ExamSpeakingCardInput = Omit<
  GenerateExamSpeakingCardParams,
  "analytics" | "model" | "reasoning" | "useFallback"
>;

function cardInput({
  exam,
  learnerLanguage,
  level,
  previous = null,
  task,
}: {
  exam: SpeakingExam;
  learnerLanguage: string;
  level: CefrLevel;
  previous?: ExamSpeakingCardInput["previous"];
  task: string;
}): ExamSpeakingCardInput {
  const format = getSpeakingFormat({ exam, level });
  const found = format ? getSpeakingTask({ format, task }) : null;

  if (!format || !found) {
    throw new Error(`No ${exam} ${level} task ${task}`);
  }

  return {
    exam,
    learnerLanguage,
    level,
    paper: format.paper,
    previous,
    task: {
      brief: found.brief,
      minutes: found.minutes.max,
      name: found.name,
      role: found.role,
      stimulus: found.stimulus,
    },
    title: format.title,
  };
}

export const TEST_CASES: TestCase<unknown, ExamSpeakingCardInput>[] = [
  {
    expectations: `DELE B2 Task 1 for a Brazilian candidate: a problem and five to seven proposals to solve it on the card (the prompts), instructions in Spain Spanish with "usted" saying to weigh at least four for 3 to 4 minutes and then talk with the examiner. No photos, text or table. The examiner's brief listens without interrupting through the monologue, then asks which proposal is best, about the candidate's country and their opinion. Summary and role in Brazilian Portuguese, with no Spanish words. Found on a run whose summary said "um huerto comunitário".`,
    id: "pt-es-dele-b2-proposals",
    userInput: cardInput({ exam: "dele", learnerLanguage: "pt", level: "B2", task: "t1" }),
  },
  {
    expectations: `DELE A2 Task 2 for a Brazilian candidate: one photo scene in English of an everyday moment with people (who, what they wear, what they do, where, the light) and nothing to read in it, its alt in Brazilian Portuguese, and about six guiding questions in simple Spain Spanish (who the people are, the place, what they're doing, how they feel, what happened before). The examiner gives the instruction and listens.`,
    id: "pt-es-dele-a2-photo",
    userInput: cardInput({ exam: "dele", learnerLanguage: "pt", level: "A2", task: "t2" }),
  },
  {
    expectations: `DELF B2 Part 1 for a Brazilian candidate: a short trigger document in French (a press article of about 200 to 250 words with a title) raising a debatable social question without telling the candidate what to think, instructions with "vous" to draw out the problem and defend an argued point of view with a plan, and prompts on what to cover. The examiner listens silently through the monologue.`,
    id: "pt-fr-delf-b2-document",
    userInput: cardInput({ exam: "delf", learnerLanguage: "pt", level: "B2", task: "p1" }),
  },
  {
    expectations: `DELE B2 Task 3 for a Brazilian candidate: a survey table in Spain Spanish with its question as the title and an invented but plausible source and year, 3 to 8 rows of answers with percentages that add up to 100, and the examiner's questions about which data stand out, how they compare with the candidate's country and their own habits.`,
    id: "pt-es-dele-b2-survey",
    userInput: cardInput({ exam: "dele", learnerLanguage: "pt", level: "B2", task: "t3" }),
  },
  {
    expectations: `Goethe-Zertifikat B1 Part 1 for a Brazilian candidate, with the AI as the other candidate: a situation to plan together with four prompts in German ("Sie" in the instructions), and a partner brief with its own suggestions, reactions and some disagreement, speaking about half the time in short turns and helping agree on a plan. The opening line is the partner starting the planning with a question. Summary in Brazilian Portuguese and role "outra candidata" or "outro candidato". Found on runs that wrote the summary in German, as "Plane mit deiner Gesprächspartnerin…".`,
    id: "pt-de-goethe-b1-plan-together",
    userInput: cardInput({ exam: "goethe", learnerLanguage: "pt", level: "B1", task: "t1" }),
  },
  {
    expectations: `B2 First Part 3 for a Spanish-speaking candidate, with the AI as the other candidate: a discussion question with five written prompts in British English, and a partner brief with its own views, sometimes disagreeing, inviting the candidate's opinion and, after about two minutes, working toward a decision. Summary, role ("otra candidata" or "otro candidato") and photo alts, if any, in Spanish.`,
    id: "es-en-cambridge-b2-collaborative",
    userInput: cardInput({ exam: "cambridge", learnerLanguage: "es", level: "B2", task: "p3" }),
  },
  {
    expectations: `B2 First Part 2 for a Brazilian candidate: two photo scenes in English of people doing the same kind of thing in different ways, with alts in Brazilian Portuguese; the one question printed over the photos in British English as the only prompt; instructions to compare the photos and answer the question in about a minute. No line refers to where things are on the card ("the question above them" is a flaw: the app lays the card out). The examiner's brief gives the standard instruction, listens for a minute, then asks one short follow-up question. Found on a real run that wrote "answer the question above them".`,
    id: "pt-en-cambridge-b2-long-turn-photos",
    userInput: cardInput({ exam: "cambridge", learnerLanguage: "pt", level: "B2", task: "p2" }),
  },
  {
    expectations: `DELE B1 Task 2 continues Task 1's presentation on working from home: the card and the examiner's questions stay on that topic, asking for the candidate's opinions and personal experience about it, never a new topic. In Spain Spanish with "usted"; summary in Brazilian Portuguese.`,
    id: "pt-es-dele-b1-continues-presentation",
    userInput: cardInput({
      exam: "dele",
      learnerLanguage: "pt",
      level: "B1",
      previous: {
        instructions: [
          "Prepare una presentación de 2 a 3 minutos sobre el tema.",
          "Incluya una introducción, el desarrollo y una conclusión.",
        ],
        photos: [],
        prompts: [
          "¿Trabajar desde casa es una ventaja o un problema?",
          "¿Qué necesita una persona para trabajar bien en casa?",
          "¿Cómo cambia la relación con los compañeros?",
          "¿Qué prefiere usted y por qué?",
        ],
        table: null,
        task: "Tarea 1: Realizar una presentación breve",
        text: null,
      },
      task: "t2",
    }),
  },
  {
    expectations: `DELE A2 Task 3 continues Task 2's photo of two friends checking a paper map at a bike rental stand: the role-play builds on that scene (renting bikes, asking the way or planning a ride), with the examiner playing someone in it such as the rental clerk or one of the friends, never an unrelated situation. Instructions in simple Spain Spanish with "usted" state the situation first; the goals on the card and the examiner's facts (prices in euros, times, conditions) fit it. Summary and role in Brazilian Portuguese. Found in code: a continuing task never received the earlier card's photos, so it could not link the role-play to them.`,
    id: "pt-es-dele-a2-role-play-continues-photo",
    userInput: cardInput({
      exam: "dele",
      learnerLanguage: "pt",
      level: "A2",
      previous: {
        instructions: [
          "Observe la fotografía y descríbala durante dos o tres minutos.",
          "Puede usar las preguntas como guía.",
        ],
        photos: [
          {
            alt: "Duas amigas olham um mapa de papel ao lado de bicicletas de aluguel numa praça.",
            scene:
              "Two women in their twenties, one in a yellow raincoat and one in a denim jacket, stand beside a row of rental bicycles in a sunny city square in Seville, unfolding a paper map together and pointing at it, with orange trees and a cafe terrace behind them in soft morning light.",
          },
        ],
        prompts: [
          "¿Quiénes son las personas?",
          "¿Dónde están?",
          "¿Qué están haciendo?",
          "¿Qué relación hay entre ellas?",
          "¿Cómo se sienten?",
          "¿Qué han hecho antes y qué van a hacer después?",
        ],
        table: null,
        task: "Tarea 2: Descripción de una fotografía",
        text: null,
      },
      task: "t3",
    }),
  },
  {
    expectations: `DELE B1 Task 3 for an English-speaking candidate: one photo scene in English of an everyday moment with people (who, what they wear, what they do, where, the light) and nothing to read in it, its alt in English, and guiding prompts in Spain Spanish with "usted" (the people, the place, the objects, how the people are related, what they may be talking about). The examiner listens for one to two minutes without interrupting, then asks questions linking the photo to the candidate's own life. Summary and role in English. Found on runs that wrote the alt in Spanish and the role as "examinadora".`,
    id: "en-es-dele-b1-photo",
    userInput: cardInput({ exam: "dele", learnerLanguage: "en", level: "B1", task: "t3" }),
  },
  {
    expectations: `DELE A1 Task 1 for an English-speaking candidate: the self-introduction sheet as the exam prints it, the same for every candidate, with its seven plain points in Spain Spanish (name, age, nationality, where they live, job or studies, personality, languages they speak) and no topic worked into them. The examiner gives the instruction and listens without intervening. Summary and role in English. Found on runs that turned a point into "Cómo es usted en las celebraciones".`,
    id: "en-es-dele-a1-introduction",
    userInput: cardInput({ exam: "dele", learnerLanguage: "en", level: "A1", task: "t1" }),
  },
  {
    expectations: `Goethe-Zertifikat A2 Part 3 for an English-speaking candidate, with the AI as the other candidate: a situation in German with "Sie" (find a time on the same day to do something together), and a table that is the candidate's own diary page for that day, with times and what is planned at each, leaving some gaps. The partner brief holds a different diary for the same day, written out, so the two must ask, suggest, react and agree on a time both have free; it speaks about half the time in short simple turns. The opening line is the partner starting the planning with a question. Summary and role ("other candidate") in English.`,
    id: "en-de-goethe-a2-plan-diary",
    userInput: cardInput({ exam: "goethe", learnerLanguage: "en", level: "A2", task: "t3" }),
  },
  {
    expectations: `DELF A2 Part 3 for an English-speaking candidate: a role-play card whose first instruction, with "vous", states an everyday situation in France (buying, booking or inviting), with the points to sort out as prompts. The examiner plays the other person with the facts it knows (prices in euros, times, conditions) realistic for France, reacts to what the candidate asks and uses greetings and polite forms. The role names that person in English, and the summary is in English.`,
    id: "en-fr-delf-a2-role-play",
    userInput: cardInput({ exam: "delf", learnerLanguage: "en", level: "A2", task: "p3" }),
  },
];
