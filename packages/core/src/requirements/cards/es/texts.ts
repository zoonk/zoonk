import { type Requirement } from "../../requirement-contract";

type OfficialText = Requirement["texts"][number];

const BOE = "https://www.boe.es/buscar/act.php?id=";
const READ_ON = "2026-12-23";

export const LO_10_2022: OfficialText = {
  id: "lo-10-2022",
  name: "Ley Orgánica 10/2022",
  readOn: READ_ON,
  title: "Ley Orgánica 10/2022, de 6 de septiembre, de garantía integral de la libertad sexual",
  url: `${BOE}BOE-A-2022-14630`,
};

export const LO_3_2007: OfficialText = {
  id: "lo-3-2007",
  name: "Ley Orgánica 3/2007",
  readOn: READ_ON,
  title: "Ley Orgánica 3/2007, de 22 de marzo, para la igualdad efectiva de mujeres y hombres",
  url: `${BOE}BOE-A-2007-6115`,
};

export const RD_1026_2024: OfficialText = {
  id: "rd-1026-2024",
  name: "Real Decreto 1026/2024",
  readOn: READ_ON,
  title:
    "Real Decreto 1026/2024, de 8 de octubre, por el que se desarrolla el conjunto planificado de las medidas para la igualdad y no discriminación de las personas LGTBI en las empresas",
  url: `${BOE}BOE-A-2024-20402`,
};

export const LEY_4_2023: OfficialText = {
  id: "ley-4-2023",
  name: "Ley 4/2023",
  readOn: READ_ON,
  title:
    "Ley 4/2023, de 28 de febrero, para la igualdad real y efectiva de las personas trans y para la garantía de los derechos de las personas LGTBI",
  url: `${BOE}BOE-A-2023-5366`,
};

export const SPAIN_SAFETY: OfficialText = {
  id: "spain-safety",
  name: "Spain, Ley 31/1995",
  readOn: READ_ON,
  title: "Ley 31/1995, de 8 de noviembre, de prevención de Riesgos Laborales",
  url: `${BOE}BOE-A-1995-24292`,
};

export const SPAIN_PENAL_CODE: OfficialText = {
  id: "spain-penal-code",
  name: "Spain, Código Penal",
  readOn: READ_ON,
  title: "Ley Orgánica 10/1995, de 23 de noviembre, del Código Penal",
  url: `${BOE}BOE-A-1995-25444`,
};

export const LEY_23_2015: OfficialText = {
  id: "ley-23-2015",
  name: "Ley 23/2015",
  readOn: "2026-12-24",
  title:
    "Ley 23/2015, de 21 de julio, Ordenadora del Sistema de Inspección de Trabajo y Seguridad Social",
  url: `${BOE}BOE-A-2015-8168`,
};

export const LEY_15_2022: OfficialText = {
  id: "ley-15-2022",
  name: "Ley 15/2022",
  readOn: "2026-12-24",
  title: "Ley 15/2022, de 12 de julio, integral para la igualdad de trato y la no discriminación",
  url: `${BOE}BOE-A-2022-11589`,
};

export const AEPD_PRIORITY: OfficialText = {
  id: "aepd-canal-prioritario",
  name: "AEPD, Canal Prioritario",
  readOn: "2026-12-24",
  title: "Agencia Española de Protección de Datos: Canal Prioritario",
  url: "https://www.aepd.es/canalprioritario",
};

export const INCIBE_017: OfficialText = {
  id: "incibe-017",
  name: "El 017 de INCIBE",
  readOn: "2026-12-24",
  title: "INCIBE: Tu Ayuda en Ciberseguridad, 017",
  url: "https://www.incibe.es/linea-de-ayuda-en-ciberseguridad",
};

export const TELEFONO_016: OfficialText = {
  id: "telefono-016",
  name: "El 016",
  readOn: "2026-12-24",
  title: "Ministerio de Igualdad: Teléfono 016",
  url: "https://violenciagenero.igualdad.gob.es/informacion-3/recursos/telefono016/",
};
