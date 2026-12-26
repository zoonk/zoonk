import { type OfficialText } from "../../requirement-contract";

const READ_ON = "2026-12-26";

const PLACE = { country: "DE" };

export const GERMANY_WORKPLACES: OfficialText = {
  articles: {
    "§ 6 Abs. 1":
      "arbeitsplatzspezifische Maßnahmen, insbesondere bei Tätigkeiten auf Baustellen oder an Bildschirmgeräten",
    "§ 6 Abs. 3":
      "Diejenigen Beschäftigten, die Aufgaben der Brandbekämpfung übernehmen, hat der Arbeitgeber in der Bedienung der Feuerlöscheinrichtungen zu unterweisen.",
    "§ 6 Abs. 4":
      "Die Unterweisungen müssen vor Aufnahme der Tätigkeit stattfinden. Danach sind sie mindestens jährlich zu wiederholen. Sie haben in einer für die Beschäftigten verständlichen Form und Sprache zu erfolgen. Unterweisungen sind unverzüglich zu wiederholen, wenn sich die Tätigkeiten der Beschäftigten, die Arbeitsorganisation, die Arbeits- und Fertigungsverfahren oder die Einrichtungen und Betriebsweisen in der Arbeitsstätte wesentlich verändern und die Veränderung mit zusätzlichen Gefährdungen verbunden ist.",
  },
  id: "germany-workplaces",
  name: "ArbStättV",
  place: PLACE,
  readOn: READ_ON,
  title: "Arbeitsstättenverordnung",
  url: "https://www.gesetze-im-internet.de/arbst_ttv_2004/BJNR217910004.html",
};

export const GERMANY_SAFETY: OfficialText = {
  articles: {
    "§ 12 Abs. 1":
      "Der Arbeitgeber hat die Beschäftigten über Sicherheit und Gesundheitsschutz bei der Arbeit während ihrer Arbeitszeit ausreichend und angemessen zu unterweisen. … Die Unterweisung muß bei der Einstellung, bei Veränderungen im Aufgabenbereich, der Einführung neuer Arbeitsmittel oder einer neuen Technologie vor Aufnahme der Tätigkeit der Beschäftigten erfolgen.",
    "§ 12 Abs. 2":
      "Bei einer Arbeitnehmerüberlassung trifft die Pflicht zur Unterweisung nach Absatz 1 den Entleiher.",
    "§ 25 Abs. 2":
      "in den Fällen des Absatzes 1 Nr. 1 und 2 Buchstabe b mit einer Geldbuße bis zu fünftausend Euro, in den Fällen des Absatzes 1 Nr. 2 Buchstabe a mit einer Geldbuße bis zu dreißigtausend Euro geahndet werden.",
  },
  id: "germany-safety",
  name: "ArbSchG",
  place: PLACE,
  readOn: READ_ON,
  title: "Arbeitsschutzgesetz",
  url: "https://www.gesetze-im-internet.de/arbschg/BJNR124610996.html",
};

export const GERMANY_PREVENTION: OfficialText = {
  articles: {
    "§ 22 Abs. 2":
      "Der Unternehmer hat eine ausreichende Anzahl von Versicherten durch Unterweisung und Übung im Umgang mit Feuerlöscheinrichtungen zur Bekämpfung von Entstehungsbränden vertraut zu machen.",
    "§ 24 Abs. 6":
      "jede Erste-Hilfe-Leistung dokumentiert und diese Dokumentation fünf Jahre lang verfügbar gehalten wird.",
    "§ 26 Abs. 1":
      "Bei 2 bis zu 20 anwesenden Versicherten ein Ersthelfer … bei mehr als 20 anwesenden Versicherten … in Verwaltungs- und Handelsbetrieben 5 % … in sonstigen Betrieben 10 % … in Kindertageseinrichtungen ein Ersthelfer je Kindergruppe",
    "§ 26 Abs. 2":
      "nur Personen einsetzen, die bei einer von dem Unfallversicherungsträger für die Ausbildung zur Ersten Hilfe ermächtigten Stelle ausgebildet worden sind oder über eine sanitätsdienstliche/rettungsdienstliche Ausbildung oder eine abgeschlossene Ausbildung in einem Beruf des Gesundheitswesens verfügen.",
    "§ 26 Abs. 3":
      "Der Unternehmer hat dafür zu sorgen, dass die Ersthelfer in der Regel in Zeitabständen von zwei Jahren fortgebildet werden. … Personen mit einer sanitätsdienstlichen/rettungsdienstlichen Ausbildung oder einer entsprechenden Qualifikation in einem Beruf des Gesundheitswesens gelten als fortgebildet, wenn sie an vergleichbaren Fortbildungsveranstaltungen regelmäßig teilnehmen oder bei ihrer beruflichen oder ehrenamtlich sanitätsdienstlichen/rettungsdienstlichen Tätigkeit regelmäßig Erste-Hilfe-Maßnahmen durchführen. Der Unternehmer hat sich Nachweise über die Fortbildung vorlegen zu lassen.",
    "§ 31":
      "Für persönliche Schutzausrüstungen, die gegen tödliche Gefahren oder bleibende Gesundheitsschäden schützen sollen, hat der Unternehmer die nach § 3 Absatz 2 der PSA-Benutzungsverordnung bereitzuhaltende Benutzungsinformation den Versicherten im Rahmen von Unterweisungen mit Übungen zu vermitteln.",
    "§ 4 Abs. 1":
      "die Unterweisung muss erforderlichenfalls wiederholt werden, mindestens aber einmal jährlich erfolgen; sie muss dokumentiert werden.",
  },
  id: "germany-prevention",
  name: "DGUV Vorschrift 1",
  place: PLACE,
  readOn: READ_ON,
  title: "DGUV Vorschrift 1, Grundsätze der Prävention",
  url: "https://publikationen.dguv.de/widgets/pdf/download/article/2909",
};

export const GERMANY_PREVENTION_GUIDE: OfficialText = {
  articles: {
    "2.3.1":
      "Die für die Unterweisungen verantwortlichen Personen müssen sich davon überzeugen, dass die Versicherten die Inhalte der Unterweisungen verstanden haben … Rückfragen von Versicherten an die Unterweisenden möglich sein. … Die alleinige Übergabe von Unterweisungsinhalten zum Selbststudium reicht daher nicht aus.",
    "2.3.1, Dokumentation":
      "Die DGUV Vorschrift 1 sieht weder eine bestimmte Form der Dokumentation noch eine Unterschrift der unterweisenden Person oder der Unterwiesenen vor.",
    "4.8.3":
      "Die Fortbildung in Erster Hilfe erfolgt durch Teilnahme an einem neun Unterrichtseinheiten umfassenden Erste-Hilfe-Lehrgang.",
  },
  id: "germany-prevention-guide",
  name: "DGUV Regel 100-001",
  place: PLACE,
  readOn: READ_ON,
  title: "DGUV Regel 100-001, Grundsätze der Prävention",
  url: "https://publikationen.dguv.de/widgets/pdf/download/article/2942",
};

export const GERMANY_YOUNG_PEOPLE: OfficialText = {
  articles: {
    "§ 2 Abs. 2":
      "Jugendlicher im Sinne dieses Gesetzes ist, wer 15, aber noch nicht 18 Jahre alt ist.",
    "§ 29 Abs. 1":
      "Der Arbeitgeber hat die Jugendlichen vor Beginn der Beschäftigung und bei wesentlicher Änderung der Arbeitsbedingungen über die Unfall- und Gesundheitsgefahren, denen sie bei der Beschäftigung ausgesetzt sind, sowie über die Einrichtungen und Maßnahmen zur Abwendung dieser Gefahren zu unterweisen.",
    "§ 29 Abs. 1 Satz 2":
      "vor der erstmaligen Beschäftigung an Maschinen oder gefährlichen Arbeitsstellen oder mit Arbeiten, bei denen sie mit gesundheitsgefährdenden Stoffen in Berührung kommen",
    "§ 29 Abs. 2":
      "Die Unterweisungen sind in angemessenen Zeitabständen, mindestens aber halbjährlich, zu wiederholen.",
  },
  id: "germany-young-people",
  name: "JArbSchG",
  place: PLACE,
  readOn: READ_ON,
  title: "Jugendarbeitsschutzgesetz",
  url: "https://www.gesetze-im-internet.de/jarbschg/BJNR009650976.html",
};

export const GERMANY_CHEMICALS: OfficialText = {
  articles: {
    "§ 14 Abs. 1":
      "Der Arbeitgeber hat sicherzustellen, dass den Beschäftigten eine schriftliche Betriebsanweisung, die der Gefährdungsbeurteilung nach § 6 Rechnung trägt, in einer für die Beschäftigten verständlichen Form und Sprache zugänglich gemacht wird.",
    "§ 14 Abs. 2":
      "mündlich unterwiesen werden. Teil dieser Unterweisung ist ferner eine allgemeine arbeitsmedizinisch-toxikologische Beratung. … über die Voraussetzungen, unter denen sie Anspruch auf arbeitsmedizinische Vorsorgeuntersuchungen … haben … Die Unterweisung muss vor Aufnahme der Beschäftigung und danach mindestens jährlich arbeitsplatzbezogen durchgeführt werden. … Inhalt und Zeitpunkt der Unterweisung sind schriftlich festzuhalten und von den Unterwiesenen durch Unterschrift zu bestätigen.",
    "§ 6 Abs. 13":
      "eine nur geringe Gefährdung der Beschäftigten und reichen die nach § 8 zu ergreifenden Maßnahmen zum Schutz der Beschäftigten aus, so müssen keine weiteren Maßnahmen des Abschnitts 4 ergriffen werden.",
  },
  id: "germany-chemicals",
  name: "GefStoffV",
  place: PLACE,
  readOn: READ_ON,
  title: "Gefahrstoffverordnung",
  url: "https://www.gesetze-im-internet.de/gefstoffv_2010/BJNR164400010.html",
};

export const GERMANY_CHEMICALS_FINES: OfficialText = {
  articles: {
    "§ 26 Abs. 3":
      "Nummer 8 Buchstabe b und Nummer 10 … mit einer Geldbuße bis zu fünfzigtausend Euro",
  },
  id: "germany-chemicals-fines",
  name: "ChemG, § 26",
  place: PLACE,
  readOn: READ_ON,
  title: "§ 26 ChemG, Ordnungswidrigkeiten",
  url: "https://www.gesetze-im-internet.de/chemg/__26.html",
};

export const GERMANY_EQUIPMENT: OfficialText = {
  articles: {
    "Anhang 1, 1.9":
      "selbstfahrende Arbeitsmittel nur von Beschäftigten geführt werden, die hierfür geeignet sind und eine angemessene Unterweisung erhalten haben",
    "§ 12 Abs. 1":
      "Der Arbeitgeber hat die Beschäftigten vor Aufnahme der Verwendung von Arbeitsmitteln tätigkeitsbezogen anhand der Informationen nach Satz 1 zu unterweisen. Danach hat er in regelmäßigen Abständen, mindestens jedoch einmal jährlich, weitere Unterweisungen durchzuführen. Das Datum einer jeden Unterweisung und die Namen der Unterwiesenen hat er schriftlich festzuhalten.",
    "§ 12 Abs. 2":
      "Bevor Beschäftigte Arbeitsmittel erstmalig verwenden, hat der Arbeitgeber ihnen eine schriftliche Betriebsanweisung für die Verwendung des Arbeitsmittels in einer für die Beschäftigten verständlichen Form und Sprache an geeigneter Stelle zur Verfügung zu stellen. Satz 1 gilt nicht für Arbeitsmittel, für die keine Gebrauchsanleitung nach § 3 Absatz 4 des Produktsicherheitsgesetzes mitgeliefert werden muss. Anstelle einer Betriebsanweisung kann der Arbeitgeber auch eine bei der Bereitstellung des Arbeitsmittels auf dem Markt mitgelieferte Gebrauchsanleitung oder Betriebsanleitung zur Verfügung stellen, wenn diese Informationen enthalten, die einer Betriebsanweisung entsprechen.",
    "§ 12 Abs. 3":
      "Ist die Verwendung von Arbeitsmitteln mit besonderen Gefährdungen verbunden, hat der Arbeitgeber dafür zu sorgen, dass diese nur von hierzu beauftragten Beschäftigten verwendet werden.",
  },
  id: "germany-work-equipment",
  name: "BetrSichV",
  place: PLACE,
  readOn: READ_ON,
  title: "Betriebssicherheitsverordnung",
  url: "https://www.gesetze-im-internet.de/betrsichv_2015/BJNR004910015.html",
};

export const GERMANY_INFECTIONS: OfficialText = {
  articles: {
    "§ 14 Abs. 1":
      "vor Aufnahme der Tätigkeit eine schriftliche Betriebsanweisung arbeitsbereichs- und biostoffbezogen zu erstellen. Satz 1 gilt nicht, wenn ausschließlich Tätigkeiten mit Biostoffen der Risikogruppe 1 ohne sensibilisierende oder toxische Wirkungen ausgeübt werden. Die Betriebsanweisung ist den Beschäftigten zur Verfügung zu stellen.",
    "§ 14 Abs. 2":
      "über alle auftretenden Gefährdungen und erforderlichen Schutzmaßnahmen mündlich unterwiesen werden. … Im Rahmen der Unterweisung ist auch eine allgemeine arbeitsmedizinische Beratung durchzuführen",
    "§ 14 Abs. 3":
      "Die Unterweisung muss vor Aufnahme der Beschäftigung und danach mindestens jährlich arbeitsplatzbezogen durchgeführt werden sowie in einer für die Beschäftigten verständlichen Form und Sprache erfolgen. Inhalt und Zeitpunkt der Unterweisung hat der Arbeitgeber schriftlich festzuhalten und sich von den unterwiesenen Beschäftigten durch Unterschrift bestätigen zu lassen.",
  },
  id: "germany-biological-agents",
  name: "BioStoffV",
  place: PLACE,
  readOn: READ_ON,
  title: "Biostoffverordnung",
  url: "https://www.gesetze-im-internet.de/biostoffv_2013/BJNR251410013.html",
};

export const GERMANY_LIFTING: OfficialText = {
  articles: {
    "§ 4":
      "genaue Angaben zu machen über die sachgemäße manuelle Handhabung von Lasten und über die Gefahren, denen die Beschäftigten insbesondere bei unsachgemäßer Ausführung der Tätigkeit ausgesetzt sind.",
  },
  id: "germany-lifting",
  name: "LasthandhabV",
  place: PLACE,
  readOn: READ_ON,
  title: "Lastenhandhabungsverordnung",
  url: "https://www.gesetze-im-internet.de/lasthandhabv/BJNR184200996.html",
};

export const GERMANY_PROTECTION: OfficialText = {
  articles: {
    "§ 3 Abs. 1":
      "Bei der Unterweisung nach § 12 des Arbeitsschutzgesetzes hat der Arbeitgeber die Beschäftigten darin zu unterweisen, wie die persönlichen Schutzausrüstungen sicherheitsgerecht benutzt werden. Soweit erforderlich, führt er eine Schulung in der Benutzung durch.",
    "§ 3 Abs. 2":
      "Für jede bereitgestellte persönliche Schutzausrüstung hat der Arbeitgeber erforderliche Informationen für die Benutzung in für die Beschäftigten verständlicher Form und Sprache bereitzuhalten.",
  },
  id: "germany-protective-equipment",
  name: "PSA-BV",
  place: PLACE,
  readOn: READ_ON,
  title: "PSA-Benutzungsverordnung",
  url: "https://www.gesetze-im-internet.de/psa-bv/BJNR184110996.html",
};

export const GERMANY_NOISE: OfficialText = {
  articles: {
    "§ 11 Abs. 1":
      "eine Unterweisung erhalten, die auf den Ergebnissen der Gefährdungsbeurteilung beruht und die Aufschluss über die mit der Exposition verbundenen Gesundheitsgefährdungen gibt. Sie muss vor Aufnahme der Beschäftigung und danach in regelmäßigen Abständen, jedoch immer bei wesentlichen Änderungen der belastenden Tätigkeit, erfolgen.",
    "§ 11 Abs. 3":
      "die betroffenen Beschäftigten eine allgemeine arbeitsmedizinische Beratung erhalten.",
    "§ 16 Abs. 1 Nr. 11":
      "entgegen § 11 Abs. 1 nicht sicherstellt, dass die Beschäftigten eine Unterweisung erhalten",
    "§ 6":
      "Untere Auslösewerte: L (tief) EX,8h = 80 dB(A) beziehungsweise L (tief) pC,peak = 135 dB(C).",
  },
  id: "germany-noise",
  name: "LärmVibrationsArbSchV",
  place: PLACE,
  readOn: READ_ON,
  title: "Lärm- und Vibrations-Arbeitsschutzverordnung",
  url: "https://www.gesetze-im-internet.de/l_rmvibrationsarbschv/BJNR026110007.html",
};
