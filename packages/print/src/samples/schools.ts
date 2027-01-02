import { type PrintItem } from "../server/print-set";
import { LEAF_CREST, RIVER_CREST, SUN_CREST } from "./pictures";

export type Sample = {
  items: PrintItem[];
  lang: string;
  name: string;
  sides?: 1 | 2;
  title: string;
};

export const US_SCHOOL = { crest: RIVER_CREST, name: "Thistlewick Middle School" };
export const BRAZIL_SCHOOL = { crest: LEAF_CREST, name: "Escola Municipal Pedra do Ipê Azul" };
export const MEXICO_SCHOOL = {
  crest: SUN_CREST,
  name: "Escuela Primaria Los Colibríes de Arenaluz",
};
export const TURKEY_SCHOOL = { name: "Gökçeçınar Işıklı Ortaokulu" };
export const JAPAN_SCHOOL = { name: "星凪市立ほしなぎ第三小学校" };
export const KOREA_SCHOOL = { name: "은하나루초등학교" };
