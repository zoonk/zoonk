import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { type StoreMarket } from "../studio/src/store/store-frames.ts";

const catalog = z.record(z.string(), z.tuple([z.string(), z.string().nullable()]));
export function readCaptions(directory: string, market: StoreMarket) {
  const captions = catalog.parse(
    JSON.parse(readFileSync(join(directory, "captions.json"), "utf8")),
  );

  if (market === "en-US") {
    captions.intro = ["Practice renting", "an apartment"];
  }

  if (market === "en-GB") {
    captions.intro = ["Practise", "renting a flat"];
    captions.speaking = ["Practise speaking", "Spanish"];
  }

  if (market === "es-MX" || market === "es-419") {
    captions.intro = ["Practica cómo", "rentar un departamento"];
  }

  if (market === "pt-PT") {
    captions.plan = ["O teu objetivo.", "O teu plano."];
    captions.progress = ["Vê até onde", "chegaste"];
    captions.retry = ["Tenta", "de novo"];
    captions.speaking = ["Pratica", "inglês"];
    captions.intro = ["Treina como", "arrendar casa"];
    captions.tutor = ["Pergunta ao teu", "tutor de IA"];
    captions.duel = ["Vence o", "Pegadinha"];
    captions.mock = ["Faz um simulado", "com tempo limite"];
    captions.reply = ["Monta a", "tua resposta"];
    captions.languagePlan = ["O teu plano", "de inglês"];
    captions.result = ["Vê o teu", "resultado"];
    captions.review = ["Confere", "cada resposta"];
    captions.earth = ["Identifica as", "partes do diagrama"];
    captions.motion = ["Move e vê", "o que muda"];
    captions.feedback = ["Fala com mais", "naturalidade"];
    captions.lesson = ["Aprende", "na prática"];
    captions.search = ["Transforma objetivos", "em aulas"];
  }

  return captions;
}
