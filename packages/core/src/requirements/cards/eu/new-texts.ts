import { type LawWithoutCourse } from "../../requirement-contract";

type OfficialText = LawWithoutCourse["texts"][number];

const READ_ON = "2026-12-26";
const EUR_LEX = "https://eur-lex.europa.eu/eli";
const GERMANY = "https://www.gesetze-im-internet.de";
const FRANCE = "https://code.travail.gouv.fr/code-du-travail";

function text(id: string, name: string, title: string, url: string): OfficialText {
  return { id, name, readOn: READ_ON, title, url };
}

export const FOOD_REGULATION = text(
  "food-regulation",
  "Regulation 852/2004",
  "Regulation (EC) No 852/2004 on the hygiene of foodstuffs, as amended",
  `${EUR_LEX}/reg/2004/852/2021-03-24`,
);

export const CHEMICALS_DIRECTIVE = text(
  "chemicals-directive",
  "Directive 98/24",
  "Council Directive 98/24/EC on the risks of chemical agents at work, as amended",
  `${EUR_LEX}/dir/1998/24/2019-07-26`,
);

export const LIFTING_DIRECTIVE = text(
  "lifting-directive",
  "Directive 90/269",
  "Council Directive 90/269/EEC on the manual handling of loads, as amended",
  `${EUR_LEX}/dir/1990/269/2019-07-26`,
);

export const EQUIPMENT_DIRECTIVE = text(
  "work-equipment-directive",
  "Directive 2009/104",
  "Directive 2009/104/EC on the use of work equipment",
  `${EUR_LEX}/dir/2009/104/oj`,
);

export const PROTECTION_DIRECTIVE = text(
  "protective-equipment-directive",
  "Directive 89/656",
  "Council Directive 89/656/EEC on personal protective equipment, as amended",
  `${EUR_LEX}/dir/1989/656/2019-11-20`,
);

export const INFECTIONS_DIRECTIVE = text(
  "biological-agents-directive",
  "Directive 2000/54",
  "Directive 2000/54/EC on biological agents at work, as amended",
  `${EUR_LEX}/dir/2000/54/2020-06-24`,
);

export const MONEY_DIRECTIVE = text(
  "money-laundering-directive",
  "Directive 2015/849",
  "Directive (EU) 2015/849 on money laundering and terrorist financing, as amended",
  `${EUR_LEX}/dir/2015/849/2024-12-30`,
);

export const GERMANY_FOOD_ILLNESS = text(
  "germany-infection-law",
  "Germany, IfSG",
  "§ 43 IfSG, Belehrung, Bescheinigung des Gesundheitsamtes",
  `${GERMANY}/ifsg/__43.html`,
);

export const GERMANY_FOOD_HYGIENE = text(
  "germany-food-hygiene",
  "Germany, LMHV",
  "§ 4 LMHV, Schulung",
  `${GERMANY}/lmhv_2007/__4.html`,
);

export const GERMANY_CHEMICALS = text(
  "germany-chemicals",
  "Germany, GefStoffV",
  "§ 14 GefStoffV, Unterrichtung und Unterweisung der Beschäftigten",
  `${GERMANY}/gefstoffv_2010/__14.html`,
);

export const GERMANY_EQUIPMENT = text(
  "germany-work-equipment",
  "Germany, BetrSichV",
  "§ 12 BetrSichV, Unterweisung und besondere Beauftragung von Beschäftigten",
  `${GERMANY}/betrsichv_2015/__12.html`,
);

export const GERMANY_INFECTIONS = text(
  "germany-biological-agents",
  "Germany, BioStoffV",
  "§ 14 BioStoffV, Betriebsanweisung und Unterweisung der Beschäftigten",
  `${GERMANY}/biostoffv_2013/__14.html`,
);

export const GERMANY_YOUNG_PEOPLE = text(
  "germany-young-people",
  "Germany, JArbSchG",
  "§ 29 JArbSchG, Unterweisung über Gefahren",
  `${GERMANY}/jarbschg/__29.html`,
);

export const FRANCE_FOOD = text(
  "france-food-hygiene",
  "France, hygiène alimentaire",
  "Entreprendre Service Public, Règles d’hygiène dans la restauration et les commerces alimentaires",
  "https://entreprendre.service-public.gouv.fr/vosdroits/F32189",
);

export const FRANCE_SAFETY = text(
  "france-safety",
  "France, Code du travail L4141-2",
  "Code du travail, article L4141-2",
  `${FRANCE}/l4141-2`,
);

export const FRANCE_FIRST_AID = text(
  "france-first-aid",
  "France, Code du travail R4224-15",
  "Code du travail, article R4224-15",
  `${FRANCE}/r4224-15`,
);

export const FRANCE_FIRE_DRILLS = text(
  "france-fire-drills",
  "France, Code du travail R4227-39",
  "Code du travail, article R4227-39",
  `${FRANCE}/r4227-39`,
);

export const ITALY_SAFETY_HOURS = text(
  "italy-safety-hours",
  "Italy, Accordo Stato-Regioni 2025",
  "Accordo Stato-Regioni del 17 aprile 2025 sulla formazione in materia di salute e sicurezza",
  "https://www.statoregioni.it/media/owuphvgy/p-9-csr-atto-rep-n-59-17apr2025.pdf",
);

export const ITALY_FIRST_AID = text(
  "italy-first-aid",
  "Italy, D.M. 388/2003",
  "Decreto 15 luglio 2003, n. 388, sul pronto soccorso aziendale",
  "https://www.gazzettaufficiale.it/atto/serie_generale/caricaArticolo?art.progressivo=0&art.idArticolo=3&art.versione=1&art.codiceRedazionale=004G0046&art.dataPubblicazioneGazzetta=2004-02-03&art.idGruppo=0&art.idSottoArticolo1=10&art.idSottoArticolo=1&art.flagTipoArticolo=0",
);

export const POLAND_LABOR_CODE = text(
  "poland-labor-code",
  "Poland, Kodeks pracy",
  "Kodeks pracy, Dz.U. 2025 poz. 277",
  "https://api.sejm.gov.pl/eli/acts/DU/2025/277/text.pdf",
);

export const PORTUGAL_SAFETY = text(
  "portugal-safety",
  "Portugal, Lei 102/2009",
  "Lei n.º 102/2009, regime jurídico da promoção da segurança e saúde no trabalho",
  "https://www.pgdlisboa.pt/leis/lei_mostra_articulado.php?nid=1158&tabela=leis",
);
