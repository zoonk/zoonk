import { type LawWithoutCourse } from "../../requirement-contract";
import { GERMANY_MONEY } from "../de/texts";
import { SPAIN_MONEY, SPAIN_MONEY_RULES } from "../es/texts";
import { describeLaw } from "../law-without-course";
import { PORTUGAL_MONEY } from "../pt/texts";
import { NOT_READ, silent } from "../unsaid";
import { ITALY_MONEY } from "./italy-texts";
import { PORTUGAL, SPAIN } from "./places";
import { POLAND_MONEY } from "./poland-texts";
import { cite } from "./safety-claims";
import { MONEY_DIRECTIVE } from "./texts";
import { REGULARLY, UNION_LANGUAGES } from "./words";

export const euMoneyLaundering: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [
        cite(MONEY_DIRECTIVE, "article 46(1)"),
        cite(SPAIN_MONEY, "art. 29"),
        cite(GERMANY_MONEY, "§ 6 Abs. 2 Nr. 6"),
        cite(ITALY_MONEY, "art. 16, comma 3"),
        cite(PORTUGAL_MONEY, "artigo 55.º, n.º 2"),
        cite(POLAND_MONEY, "art. 52 ust. 1"),
      ],
      id: "course",
      words: {
        de: "Geschäfte bemerken, hinter denen Geldwäsche oder Terrorismus stecken kann, sie melden und die Daten schützen",
        en: "Noticing a deal that may hide money laundering or pay for terrorism, reporting it, and protecting the data",
        es: "Notar una operación que puede ocultar blanqueo o financiar el terrorismo, comunicarla y proteger los datos",
        fr: "Repérer une opération qui peut cacher un blanchiment ou financer le terrorisme, la signaler et protéger les données",
        it: "Notare un’operazione che può nascondere riciclaggio o finanziare il terrorismo, segnalarla e proteggere i dati",
        pl: "Rozpoznanie transakcji, za którą może stać pranie pieniędzy lub finansowanie terroryzmu, zgłoszenie jej i ochrona danych",
        pt: "Notar uma operação que pode esconder branqueamento ou financiar o terrorismo, comunicá-la e proteger os dados",
      },
    },
    {
      by: "company",
      everyMonths: 12,
      for: SPAIN,
      from: [
        cite(SPAIN_MONEY, "art. 29"),
        cite(SPAIN_MONEY_RULES, "art. 39"),
        cite(SPAIN_MONEY_RULES, "art. 31.1"),
        cite(SPAIN_MONEY_RULES, "art. 39.4"),
      ],
      id: "spain-plan",
      todo: {
        de: "Den Schulungsplan des Jahres beschließen, falls nötig",
        en: "Approve this year’s training plan, if you need one",
        es: "Aprobar el plan de formación del año, si lo necesitas",
        fr: "Approuver le plan de formation de l’année, s’il en faut un",
        it: "Approvare il piano di formazione dell’anno, se vi serve",
        pl: "Zatwierdzić plan szkoleń na ten rok, jeśli jest wymagany",
        pt: "Aprovar o plano de formação do ano, se for preciso",
      },
      words: {
        de: "Ein jährlicher Schulungsplan, passend zu euren Risiken, und schriftlich, was davon gemacht wurde. Unter anderem Buchhaltungen und Immobilienbüros unter 10 Personen, Vertreter eingerechnet, mit höchstens 2 Millionen Euro Umsatz oder Bilanz und ohne größere Gruppe brauchen keinen, nur eine externe Schulung für ihre Kontaktperson beim SEPBLAC",
        en: "A training plan each year, built on your risks, and in writing how much of it was done. Accountants, estate agents and some others don’t need one with fewer than 10 people, agents included, up to €2 million in sales or assets, and no bigger group behind them. They only need outside training for whoever answers to SEPBLAC",
        es: "Un plan de formación anual, según tus riesgos, y por escrito cuánto se cumplió. No lo necesitan contables, inmobiliarias y algunos otros con menos de 10 personas, agentes incluidos, hasta 2 millones de euros de negocio o de balance y sin un grupo mayor detrás. Solo necesitan formación externa para su representante ante el SEPBLAC",
        fr: "Un plan de formation annuel, selon vos risques, et par écrit ce qui en a été fait. Les comptables, agences immobilières et quelques autres n’en ont pas besoin avec moins de 10 personnes, agents compris, au plus 2 millions d’euros de chiffre d’affaires ou de bilan, et sans groupe plus grand derrière. Il leur faut seulement une formation externe pour leur représentant auprès du SEPBLAC",
        it: "Un piano di formazione annuale, secondo i vostri rischi, e per iscritto quanto è stato svolto. Non serve a contabili, agenzie immobiliari e pochi altri con meno di 10 persone, agenti compresi, fino a 2 milioni di euro di fatturato o bilancio e senza un gruppo più grande alle spalle. Serve solo una formazione esterna per il loro referente presso il SEPBLAC",
        pl: "Roczny plan szkoleń oparty na waszym ryzyku oraz na piśmie, co z niego wykonano. Nie potrzebują go księgowi, pośrednicy nieruchomości i niektórzy inni zatrudniający mniej niż 10 osób, razem z agentami, z obrotem lub sumą bilansową do 2 milionów euro i bez większej grupy. Potrzebują tylko szkolenia zewnętrznego dla przedstawiciela przy SEPBLAC",
        pt: "Um plano de formação anual, segundo os vossos riscos, e por escrito o que foi cumprido. Não precisam dele contabilistas, imobiliárias e alguns outros com menos de 10 pessoas, agentes incluídos, até 2 milhões de euros de negócio ou de balanço e sem um grupo maior por trás. Só precisam de formação externa para o seu representante junto do SEPBLAC",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [
    {
      for: SPAIN,
      from: [cite(SPAIN_MONEY, "art. 29"), cite(SPAIN_MONEY_RULES, "art. 31.1")],
      kind: "says",
      words: {
        de: "Der Schulungsplan des Jahres, falls ihr einen braucht",
        en: "The year’s training plan, if you need one",
        es: "El plan de formación del año, si lo necesitas",
        fr: "Le plan de formation de l’année, si vous en avez besoin",
        it: "Il piano di formazione dell’anno, se vi serve",
        pl: "Plan szkoleń na ten rok, jeśli jest wymagany",
        pt: "O plano de formação do ano, se precisarem de um",
      },
    },
    NOT_READ,
  ],
  cost: [NOT_READ],
  groups: [
    {
      again: [
        {
          for: PORTUGAL,
          from: [cite(PORTUGAL_MONEY, "artigo 55.º, n.º 2")],
          kind: "says",
          months: "inWords",
          words: REGULARLY,
        },
        {
          from: [
            cite(MONEY_DIRECTIVE, "article 46(1)"),
            cite(SPAIN_MONEY, "art. 29"),
            cite(GERMANY_MONEY, "§ 6 Abs. 2 Nr. 6"),
            cite(ITALY_MONEY, "art. 16, comma 3"),
            cite(POLAND_MONEY, "art. 52 ust. 2"),
          ],
          kind: "says",
          months: "inWords",
          words: {
            de: "Laufend. Das Gesetz nennt keine Zahl.",
            en: "Ongoing. The law gives no number.",
            es: "De forma permanente. La ley no da un número.",
            fr: "En continu. La loi ne donne pas de chiffre.",
            it: "In modo permanente. La legge non dà un numero.",
            pl: "Na bieżąco. Ustawa nie podaje liczby.",
            pt: "De forma contínua. A lei não dá um número.",
          },
        },
      ],
      first: [
        {
          countedFrom: "newRole",
          for: PORTUGAL,
          from: [cite(PORTUGAL_MONEY, "artigo 55.º, n.º 3")],
          kind: "says",
          limits: [],
          words: {
            de: "Sofort nach der Einstellung, wenn ihre Arbeit direkt damit zu tun hat.",
            en: "Right after they’re hired, when their job is directly about this.",
            es: "Inmediatamente después de contratar a la persona, si su puesto trata directamente de esto.",
            fr: "Aussitôt après l’embauche, si le poste porte directement là-dessus.",
            it: "Subito dopo l’assunzione, se il lavoro riguarda direttamente questo.",
            pl: "Zaraz po zatrudnieniu, jeśli praca dotyczy tego bezpośrednio.",
            pt: "Imediatamente após a admissão, se a função for diretamente sobre isto.",
          },
        },
        { ...silent(SPAIN_MONEY, SPAIN_MONEY_RULES), for: SPAIN },
        NOT_READ,
      ],
      from: [cite(MONEY_DIRECTIVE, "article 2(1)"), cite(MONEY_DIRECTIVE, "article 46(1)")],
      holds: [NOT_READ],
      id: "them",
      lasts: [{ ...silent(SPAIN_MONEY, SPAIN_MONEY_RULES), for: SPAIN }, NOT_READ],
      starts: [NOT_READ],
      who: {
        de: "Alle, deren Arbeit mit diesen Regeln zu tun hat, auch im Hintergrund",
        en: "Whoever’s job has to do with these rules, behind the scenes too",
        es: "Quien tiene un trabajo relacionado con estas reglas, también en la trastienda",
        fr: "Toute personne dont le travail touche à ces règles, même en coulisses",
        it: "Chi ha un lavoro legato a queste regole, anche dietro le quinte",
        pl: "Osoby, których praca wiąże się z tymi zasadami, także na zapleczu",
        pt: "Quem tem um trabalho ligado a estas regras, também nos bastidores",
      },
    },
  ],
  id: "eu-money-laundering",
  languages: UNION_LANGUAGES,
  name: {
    de: "Geldwäsche erkennen",
    en: "Money laundering",
    es: "Blanqueo de dinero",
    fr: "Blanchiment d’argent",
    it: "Riciclaggio di denaro",
    pl: "Pranie pieniędzy",
    pt: "Branqueamento de capitais",
  },
  online: [{ ...silent(SPAIN_MONEY, SPAIN_MONEY_RULES), for: SPAIN }, NOT_READ],
  places: [{ country: "EU" }],
  proof: {
    keepFor: [
      {
        after: "event",
        for: SPAIN,
        from: [cite(SPAIN_MONEY_RULES, "art. 29.2")],
        kind: "says",
        words: {
          de: "Zehn Jahre. Ab welchem Tag, sagt das Gesetz nicht.",
          en: "Ten years. The law doesn’t say from which day.",
          es: "Diez años. La norma no dice desde qué día.",
          fr: "Dix ans. La loi ne dit pas à partir de quel jour.",
          it: "Dieci anni. La legge non dice da quale giorno.",
          pl: "Dziesięć lat. Przepisy nie mówią, od którego dnia.",
          pt: "Dez anos. A lei não diz a partir de que dia.",
        },
        years: 10,
      },
      NOT_READ,
    ],
    keeps: [
      {
        fields: ["content", "date", "personName"],
        for: SPAIN,
        from: [cite(SPAIN_MONEY, "art. 29"), cite(SPAIN_MONEY_RULES, "art. 39")],
        kind: "says",
        words: {
          de: "Der Nachweis, wer an welchem Kurs teilgenommen hat. Mit Jahresplan auch der Plan und was davon erfüllt wurde.",
          en: "Proof of who took which course. With a yearly plan, the plan too, and how much of it was done.",
          es: "La acreditación de quién hizo cada curso. Con plan anual, también el plan y su grado de cumplimiento.",
          fr: "La preuve de qui a suivi quel cours. Avec un plan annuel, aussi le plan et ce qui en a été fait.",
          it: "La prova di chi ha seguito quale corso. Con un piano annuale, anche il piano e quanto è stato svolto.",
          pl: "Dowód, kto ukończył który kurs. Przy planie rocznym także plan i stopień jego wykonania.",
          pt: "A prova de quem fez cada curso. Com plano anual, também o plano e o que foi cumprido.",
        },
      },
      {
        fields: ["content", "date", "personName"],
        for: PORTUGAL,
        from: [cite(PORTUGAL_MONEY, "artigo 55.º, n.º 5")],
        kind: "says",
        words: {
          de: "Ein vollständiges, aktuelles Verzeichnis jeder Schulung.",
          en: "A full, up-to-date record of every training.",
          es: "Un registro completo y al día de cada formación.",
          fr: "Un registre complet et à jour de chaque formation.",
          it: "Un registro completo e aggiornato di ogni formazione.",
          pl: "Pełny i aktualny rejestr wszystkich szkoleń.",
          pt: "Um registo completo e atualizado de cada formação.",
        },
      },
      NOT_READ,
    ],
  },
  subject: "moneyLaundering",
  texts: [
    SPAIN_MONEY,
    SPAIN_MONEY_RULES,
    GERMANY_MONEY,
    ITALY_MONEY,
    PORTUGAL_MONEY,
    POLAND_MONEY,
    MONEY_DIRECTIVE,
  ],
  who: {
    alsoIn: [
      {
        places: [{ country: "FR" }],
        words: {
          de: "Jedes Land hat sein eigenes Gesetz dazu: Das von Frankreich haben wir noch nicht gelesen.",
          en: "Each country has its own law on it, and we haven’t read France’s yet.",
          es: "Cada país tiene su propia ley, y aún no hemos leído la de Francia.",
          fr: "Chaque pays a sa propre loi, et nous n’avons pas encore lu celle de la France.",
          it: "Ogni Paese ha la sua legge, e non abbiamo ancora letto quella della Francia.",
          pl: "Każdy kraj ma własną ustawę, a francuskiej jeszcze nie przeczytaliśmy.",
          pt: "Cada país tem a sua própria lei, e ainda não lemos a de França.",
        },
      },
    ],
    from: [cite(MONEY_DIRECTIVE, "article 2(1)"), cite(SPAIN_MONEY, "art. 2.1.l y m")],
    words: {
      de: "Buchhaltung, Steuerberatung, Immobilienbüros bei Verkäufen und teuren Vermietungen, Notariate und andere, die das Gesetz nennt.",
      en: "Accountants, tax advisers, estate agents for sales and costly rentals, notaries and others the law names.",
      es: "Contables, asesores fiscales, inmobiliarias en ventas y alquileres caros, notarías y otros que nombra la ley.",
      fr: "Comptables, conseillers fiscaux, agences immobilières pour les ventes et les locations chères, notaires et d’autres que la loi nomme.",
      it: "Commercialisti, consulenti fiscali, agenzie immobiliari per vendite e affitti costosi, notai e altri indicati dalla legge.",
      pl: "Księgowi, doradcy podatkowi, pośrednicy nieruchomości przy sprzedaży i drogim najmie, notariusze i inni wymienieni w prawie.",
      pt: "Contabilistas, consultores fiscais, imobiliárias em vendas e arrendamentos caros, notários e outros que a lei refere.",
    },
  },
  work: ["moneyOrHomes"],
});
