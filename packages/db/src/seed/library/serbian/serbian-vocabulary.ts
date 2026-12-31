import { en } from "../../_utils/localize";
import { type SeedCourse } from "../types";

export const serbianSentences: SeedCourse["sentences"] = [
  { romanization: "Dobar dan", text: "Добар дан" },
  { romanization: "Ja sam Ana", text: "Ја сам Ана" },
  { romanization: "Dobar dan, ja sam Ana", text: "Добар дан, ја сам Ана" },
  { romanization: "Doviđenja, Marko", text: "Довиђења, Марко" },
  { romanization: "Kako ste?", text: "Како сте?" },
  { romanization: "Dobar dan. Kako ste?", text: "Добар дан. Како сте?" },
  { romanization: "Kako se zovete?", text: "Како се зовете?" },
  { romanization: "Dobro, hvala. A Vi?", text: "Добро, хвала. А Ви?" },
  { romanization: "Izvinite, Marko", text: "Извините, Марко" },
  { romanization: "Da, molim Vas, Marko", text: "Да, молим Вас, Марко" },
  { romanization: "Hvala Vam. Doviđenja, Marko", text: "Хвала Вам. Довиђења, Марко" },
  { romanization: "Hvala Vam", text: "Хвала Вам" },
  { romanization: "Da, molim Vas", text: "Да, молим Вас" },
  { romanization: "Hvala Vam, Marko", text: "Хвала Вам, Марко" },
  { romanization: "Nisam razumela", text: "Нисам разумела" },
  { romanization: "Izvinite, nisam razumela", text: "Извините, нисам разумела" },
  { romanization: "Ponovite sporije, molim Vas", text: "Поновите спорије, молим Вас" },
  { romanization: "Izvinite, Marko. Nisam razumela", text: "Извините, Марко. Нисам разумела" },
];

export const serbianWords: SeedCourse["words"] = [
  {
    pronunciation: en("DOH-bahr DAHN"),
    romanization: "Dobar dan",
    text: "Добар дан",
    tip: en("Keep the vowel in the first syllable steady, rather than gliding as in English “go.”"),
  },
  { pronunciation: en("YAH sahm"), romanization: "Ja sam", text: "Ја сам" },
  {
    pronunciation: en("doh-vee-JEH-nyah"),
    romanization: "Doviđenja",
    text: "Довиђења",
    tip: en("For “ђ,” make a soft “j” sound with your tongue close to the roof of your mouth."),
  },
  { pronunciation: en("KAH-koh STEH"), romanization: "Kako ste?", text: "Како сте?" },
  {
    pronunciation: en("DOH-broh HVAH-lah ah VEE"),
    romanization: "Dobro, hvala. A Vi?",
    text: "Добро, хвала. А Ви?",
    tip: en("Start “хвала” with a light h followed by v, without a vowel between them."),
  },
  {
    pronunciation: en("KAH-koh seh ZOH-veh-teh"),
    romanization: "Kako se zovete?",
    text: "Како се зовете?",
  },
  { pronunciation: en("eez-VEE-nee-teh"), romanization: "Izvinite", text: "Извините" },
  { pronunciation: en("DAH, MOH-leem VAHS"), romanization: "Da, molim Vas", text: "Да, молим Вас" },
  {
    pronunciation: en("HVAH-lah VAHM"),
    romanization: "Hvala Vam",
    text: "Хвала Вам",
    tip: en("Start with a breathy h followed immediately by v, without a vowel between them."),
  },
  {
    pronunciation: en("NEE-sahm rah-ZOO-meh-lah"),
    romanization: "Nisam razumela",
    text: "Нисам разумела",
    tip: en("Tap your tongue briefly against the ridge behind your upper teeth for the r."),
  },
  {
    pronunciation: en("poh-NOH-vee-teh SPOH-ree-yeh, MOH-leem VAHS"),
    romanization: "Ponovite sporije, molim Vas",
    text: "Поновите спорије, молим Вас",
    tip: en("Tap your tongue briefly behind your upper teeth for the r in “спорије”."),
  },
];
