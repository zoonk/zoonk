/* oxlint-disable max-lines -- One law is one file, in every language it’s read in. */
import { type Requirement } from "../../requirement-contract";
import { SPAIN_PENAL_CODE } from "../es/texts";
import { FRANCE_AFA } from "../fr/texts";
import { PORTUGAL_RGPC } from "../pt/texts";
import { NOT_READ } from "../unsaid";
import { PORTUGAL } from "./places";
import { CORRUPTION_DIRECTIVE, WHISTLEBLOWER_DIRECTIVE } from "./texts";
import { EVERYBODY, UNION_LANGUAGES } from "./words";

const directive = (article: string) => ({ article, text: CORRUPTION_DIRECTIVE.id });
const whistleblowers = (article: string) => ({ article, text: WHISTLEBLOWER_DIRECTIVE.id });

const PROGRAM = directive("art. 16(c)");

const FROM_50_OR_FINANCE = {
  de: "50 oder mehr Beschäftigte, oder im Finanzbereich",
  en: "50 or more workers, or in finance",
  es: "50 personas o más, o en las finanzas",
  fr: "50 salariés ou plus, ou dans la finance",
  it: "50 lavoratori o più, o nella finanza",
  pl: "50 lub więcej pracowników albo finanse",
  pt: "50 pessoas ou mais, ou nas finanças",
};

const FROM_50 = {
  de: "Ab 50 Beschäftigten",
  en: "From 50 workers",
  es: "Desde 50 trabajadores",
  fr: "À partir de 50 travailleurs",
  it: "Da 50 lavoratori",
  pl: "Od 50 pracowników",
  pt: "A partir de 50 trabalhadores",
};

export const euCorruption: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [PROGRAM, directive("art. 3(a)")],
      id: "public-officials",
      words: {
        de: "Bestechung im öffentlichen Dienst, auch über andere",
        en: "Bribing a public official, even through somebody else",
        es: "Sobornar a un funcionario público, también a través de otra persona",
        fr: "Corrompre un agent public, même par un intermédiaire",
        it: "Corrompere un pubblico ufficiale, anche attraverso altri",
        pl: "Przekupienie urzędnika, także przez kogoś innego",
        pt: "Subornar um funcionário público, mesmo através de outra pessoa",
      },
    },
    {
      by: "lesson",
      from: [PROGRAM, directive("art. 4")],
      id: "between-companies",
      words: {
        de: "Bestechung zwischen Firmen: geben und annehmen",
        en: "Bribes between companies: giving and taking",
        es: "Sobornos entre empresas: dar y recibir",
        fr: "La corruption entre entreprises : donner et recevoir",
        it: "Tangenti tra aziende: dare e ricevere",
        pl: "Łapówki między firmami: dawanie i branie",
        pt: "Suborno entre empresas: dar e receber",
      },
    },
    {
      by: "lesson",
      from: [PROGRAM, directive("art. 3 and 4")],
      id: "gifts",
      words: {
        de: "Wann ein Geschenk, ein Essen oder eine Reise zur Bestechung wird",
        en: "When a gift, a meal or a trip becomes a bribe",
        es: "Cuándo un regalo, una comida o un viaje se vuelve un soborno",
        fr: "Quand un cadeau, un repas ou un voyage devient un pot-de-vin",
        it: "Quando un regalo, una cena o un viaggio diventa una tangente",
        pl: "Kiedy prezent, kolacja lub wyjazd staje się łapówką",
        pt: "Quando um presente, uma refeição ou uma viagem passa a ser suborno",
      },
    },
    {
      by: "lesson",
      from: [PROGRAM, directive("art. 6(1)")],
      id: "influence",
      words: {
        de: "Bezahlen, damit jemand seinen Einfluss auf Behörden nutzt",
        en: "Paying somebody to use their influence over officials",
        es: "Pagar a alguien para que use su influencia sobre funcionarios",
        fr: "Payer quelqu’un pour qu’il use de son influence auprès d’agents publics",
        it: "Pagare qualcuno perché usi la sua influenza su pubblici ufficiali",
        pl: "Płacenie komuś za użycie wpływów u urzędników",
        pt: "Pagar a alguém para usar a sua influência junto de funcionários públicos",
      },
    },
    {
      by: "lesson",
      from: [directive("art. 12, 13 and 14")],
      id: "consequences",
      words: {
        de: "Was der Person droht, und was der Firma",
        en: "What happens to the person, and to the company",
        es: "Qué le pasa a la persona, y qué a la empresa",
        fr: "Ce que risque la personne, et ce que risque l’entreprise",
        it: "Che cosa rischia la persona, e che cosa l’azienda",
        pl: "Co grozi osobie, a co firmie",
        pt: "O que acontece à pessoa, e à empresa",
      },
    },
    {
      by: "lesson",
      from: [directive("art. 25(1)"), whistleblowers("art. 6(1), 7 and 19")],
      id: "speak-up",
      words: {
        de: "Einen Verdacht melden, und der Schutz vor Rache",
        en: "Reporting a suspicion, and the protection for whoever does",
        es: "Avisar de una sospecha, y la protección frente a represalias",
        fr: "Signaler un soupçon, et la protection contre les représailles",
        it: "Segnalare un sospetto, e la protezione dalle ritorsioni",
        pl: "Zgłoszenie podejrzenia i ochrona przed odwetem",
        pt: "Denunciar uma suspeita, e a proteção contra represálias",
      },
    },
    {
      by: "company",
      from: [PROGRAM, { article: "art. 31 bis.2, 4 y 5", text: SPAIN_PENAL_CODE.id }],
      id: "program",
      todo: {
        de: "Regeln gegen Bestechung festlegen",
        en: "Set rules against bribery",
        es: "Fijar reglas contra el soborno",
        fr: "Fixer des règles contre la corruption",
        it: "Fissare regole contro la corruzione",
        pl: "Ustalić zasady przeciw łapówkom",
        pt: "Definir regras contra o suborno",
      },
      words: {
        de: "Regeln und Kontrollen gegen Bestechung, die wirklich angewendet werden",
        en: "Rules and controls against bribery that people really use",
        es: "Normas y controles contra el soborno que se apliquen de verdad",
        fr: "Des règles et des contrôles contre la corruption, vraiment appliqués",
        it: "Regole e controlli contro la corruzione, applicati davvero",
        pl: "Zasady i kontrole przeciw łapówkom, które naprawdę działają",
        pt: "Regras e controlos contra o suborno que sejam mesmo usados",
      },
    },
    {
      by: "company",
      from: [whistleblowers("art. 8(1) to (3)"), whistleblowers("art. 8(4)")],
      id: "reporting",
      todo: {
        de: "Einen Weg zum Melden einrichten",
        en: "Open a way to report",
        es: "Abrir un canal de denuncias",
        fr: "Ouvrir un moyen de signaler",
        it: "Aprire un canale per segnalare",
        pl: "Uruchomić sposób zgłaszania",
        pt: "Abrir um canal de denúncia",
      },
      when: FROM_50_OR_FINANCE,
      words: {
        de: "Ein Weg, Verstöße zu melden. Auch einige andere Bereiche brauchen ihn in jeder Größe",
        en: "A way to report wrongdoing. A few other fields need one at any size too",
        es: "Un canal para denunciar infracciones. Algunos otros sectores también lo necesitan con cualquier tamaño",
        fr: "Un moyen de signaler les infractions. Quelques autres domaines en ont aussi besoin, quelle que soit la taille",
        it: "Un canale per segnalare le violazioni. Serve anche in pochi altri settori, con qualsiasi dimensione",
        pl: "Sposób zgłaszania naruszeń. W kilku innych branżach też jest potrzebny, bez względu na wielkość",
        pt: "Um canal para denunciar irregularidades. Alguns outros setores também precisam dele, com qualquer dimensão",
      },
    },
  ],
  asksMore: NOT_READ,
  basis: "defense",
  before: [NOT_READ],
  check: [],
  cost: [
    {
      from: [directive("art. 14(2)"), PROGRAM],
      kind: "says",
      words: {
        de: "Kommt es zu einer Straftat, kann die Firma eine Geldstrafe bekommen. Ein Programm, das wirklich funktioniert, kann sie senken. So will es die Richtlinie, sobald euer Land sie übernommen hat.",
        en: "If a crime happens, the company can be fined. A program that really works can lower it. That’s what the directive wants, once your country brings it in.",
        es: "Si hay un delito, la empresa puede recibir una multa. Un programa que funcione de verdad puede reducirla. Es lo que pide la directiva, cuando tu país la aplique.",
        fr: "En cas d’infraction, l’entreprise peut recevoir une amende. Un programme qui marche vraiment peut la réduire. C’est ce que veut la directive, une fois appliquée par votre pays.",
        it: "Se c’è un reato, l’azienda può ricevere una multa. Un programma che funziona davvero può ridurla. Lo vuole la direttiva, quando il vostro Paese la applicherà.",
        pl: "Gdy dojdzie do przestępstwa, firma może dostać grzywnę. Program, który naprawdę działa, może ją obniżyć. Tego chce dyrektywa, gdy wasz kraj ją wdroży.",
        pt: "Se houver um crime, a empresa pode receber uma multa. Um programa que funcione de verdade pode reduzi-la. É o que a diretiva pede, quando o vosso país a aplicar.",
      },
    },
  ],
  groups: [
    {
      again: [
        {
          for: PORTUGAL,
          from: [{ article: "art. 2.º, n.º 1, e art. 9.º, n.os 1 e 2", text: PORTUGAL_RGPC.id }],
          kind: "says",
          months: "inWords",
          words: {
            de: "Je nachdem, wie stark jemand den Risiken ausgesetzt ist. Eine Zahl nennt das Gesetz nicht.",
            en: "It depends on how exposed each person is to the risks. The law gives no number.",
            es: "Según lo expuesta que esté cada persona a los riesgos. La ley no da un número.",
            fr: "Selon l’exposition de chacun aux risques. La loi ne donne pas de chiffre.",
            it: "Dipende da quanto ognuno è esposto ai rischi. La legge non dà un numero.",
            pl: "Zależnie od tego, jak bardzo ktoś jest narażony na ryzyko. Ustawa nie podaje liczby.",
            pt: "Depende de quanto cada pessoa está exposta aos riscos. A lei não dá um número.",
          },
        },
        NOT_READ,
      ],
      first: [NOT_READ],
      from: [
        PROGRAM,
        directive("art. 37(1)"),
        { article: "art. 31 bis.2 y 4", text: SPAIN_PENAL_CODE.id },
      ],
      holds: [NOT_READ],
      id: "everybody",
      isEveryone: true,
      lasts: [NOT_READ],
      starts: [NOT_READ],
      who: EVERYBODY,
    },
  ],
  id: "eu-corruption",
  languages: UNION_LANGUAGES,
  lessons: [
    {
      covers: ["public-officials", "influence"],
      title: {
        de: "Der Beamte, der einen Gefallen will",
        en: "The official who wants a favor",
        es: "El funcionario que pide un favor",
        fr: "L’agent public qui veut une faveur",
        it: "Il funzionario che chiede un favore",
        pl: "Urzędnik, który chce przysługi",
        pt: "O funcionário que quer um favor",
      },
    },
    {
      covers: ["between-companies"],
      title: {
        de: "Der Lieferant, der zu nett ist",
        en: "The supplier who’s too kind",
        es: "El proveedor demasiado amable",
        fr: "Le fournisseur trop gentil",
        it: "Il fornitore troppo gentile",
        pl: "Dostawca, który jest zbyt miły",
        pt: "O fornecedor demasiado simpático",
      },
    },
    {
      covers: ["gifts"],
      title: {
        de: "Annehmen oder ablehnen?",
        en: "Take the gift or say no?",
        es: "¿Aceptar el regalo o decir que no?",
        fr: "Accepter le cadeau ou refuser ?",
        it: "Accettare il regalo o dire no?",
        pl: "Przyjąć prezent czy odmówić?",
        pt: "Aceitar o presente ou dizer não?",
      },
    },
    {
      covers: ["consequences", "program"],
      title: {
        de: "Was auf dem Spiel steht",
        en: "What’s at stake",
        es: "Lo que está en juego",
        fr: "Ce qui est en jeu",
        it: "Che cosa c’è in gioco",
        pl: "O jaką stawkę chodzi",
        pt: "O que está em jogo",
      },
    },
    {
      covers: ["speak-up", "reporting"],
      title: {
        de: "So meldest du einen Verdacht hier",
        en: "How to report it here",
        es: "Cómo denunciarlo aquí",
        fr: "Comment le signaler ici",
        it: "Come segnalarlo qui",
        pl: "Jak to u nas zgłosić",
        pt: "Como denunciar aqui",
      },
    },
  ],
  name: {
    de: "Geschenke und Bestechung",
    en: "Gifts and bribes",
    es: "Regalos y sobornos",
    fr: "Cadeaux et corruption",
    it: "Regali e corruzione",
    pl: "Prezenty i łapówki",
    pt: "Presentes e suborno",
  },
  needs: [
    {
      id: "policy",
      words: {
        de: "Eure Regeln zu Geschenken, Essen und Reisen",
        en: "Your rules on gifts, meals and trips",
        es: "Las normas de la empresa sobre regalos, comidas y viajes",
        fr: "Les règles de l’entreprise sur les cadeaux, les repas et les voyages",
        it: "Le regole dell’azienda su regali, pasti e viaggi",
        pl: "Zasady firmy dotyczące prezentów, posiłków i wyjazdów",
        pt: "As regras da empresa sobre presentes, refeições e viagens",
      },
    },
    {
      id: "reportingChannel",
      words: {
        de: "Wo man einen Verdacht meldet",
        en: "Where to report a suspicion",
        es: "Dónde avisar de una sospecha",
        fr: "Où signaler un soupçon",
        it: "Dove segnalare un sospetto",
        pl: "Gdzie zgłosić podejrzenie",
        pt: "Onde denunciar uma suspeita",
      },
    },
  ],
  notice: [],
  offeredIn: [],
  online: [NOT_READ],
  orderedFor: [
    {
      for: { places: [{ country: "PT" }] },
      from: [{ article: "art. 2.º, n.º 1, e art. 9.º, n.os 1 e 2", text: PORTUGAL_RGPC.id }],
      words: {
        de: "Portugal: Firmen ab 50 Beschäftigten müssen alle zu ihren eigenen Regeln gegen Korruption schulen, auch die Leitung.",
        en: "Portugal: companies with 50 workers or more have to train everybody, leaders included, on the company’s own rules against corruption.",
        es: "Portugal: las empresas de 50 personas o más deben formar a todo el equipo, también a la dirección, en sus propias reglas contra la corrupción.",
        fr: "Portugal : les entreprises d’au moins 50 salariés doivent former tout le monde, dirigeants compris, à leurs propres règles contre la corruption.",
        it: "Portogallo: le aziende con almeno 50 lavoratori devono formare tutti, direzione compresa, sulle proprie regole contro la corruzione.",
        pl: "Portugalia: firmy z co najmniej 50 pracownikami muszą szkolić wszystkich, także kierownictwo, z własnych zasad antykorupcyjnych.",
        pt: "Portugal: as empresas com 50 pessoas ou mais têm de dar formação a todas as pessoas, incluindo a direção, sobre as suas próprias regras contra a corrupção.",
      },
    },
    {
      for: { places: [{ country: "FR" }] },
      from: [{ article: "§ 93, 179 et 180", text: FRANCE_AFA.id }],
      words: {
        de: "Frankreich: Firmen ab 500 Beschäftigten mit über 100 Millionen Euro Umsatz, und die Firmen eines so großen Konzerns mit Sitz in Frankreich, müssen Führungskräfte und besonders gefährdete Personen schulen.",
        en: "France: companies with 500 employees or more and over €100 million in sales, and those in a group that big whose parent is in France, have to train managers and the people most exposed.",
        es: "Francia: las empresas de 500 personas o más y ventas superiores a 100 millones de euros, y las de un grupo de ese tamaño con matriz en Francia, deben formar a los mandos y a quienes están más expuestos.",
        fr: "France : les entreprises d’au moins 500 salariés et de plus de 100 millions d’euros de chiffre d’affaires, et celles d’un groupe de cette taille dont la société mère est en France, doivent former les cadres et les personnes les plus exposées.",
        it: "Francia: le aziende con almeno 500 dipendenti e oltre 100 milioni di euro di fatturato, e quelle di un gruppo così grande con capogruppo in Francia, devono formare i dirigenti e le persone più esposte.",
        pl: "Francja: firmy z co najmniej 500 pracownikami i obrotem ponad 100 mln euro oraz firmy z tak dużej grupy, której spółka matka ma siedzibę we Francji, muszą szkolić kadrę kierowniczą i osoby najbardziej narażone.",
        pt: "França: as empresas com 500 pessoas ou mais e um volume de negócios acima de 100 milhões de euros, e as de um grupo desse tamanho com sede em França, têm de dar formação aos gestores e às pessoas mais expostas.",
      },
    },
  ],
  places: [{ country: "EU", except: ["DK"] }],
  proof: { keepFor: [NOT_READ], keeps: [NOT_READ] },
  subject: "corruption",
  texts: [
    CORRUPTION_DIRECTIVE,
    WHISTLEBLOWER_DIRECTIVE,
    SPAIN_PENAL_CODE,
    PORTUGAL_RGPC,
    FRANCE_AFA,
  ],
  who: {
    alsoIn: [
      {
        places: [{ country: "ES" }],
        words: {
          de: "In Spanien kann ein solches Programm die Firma ganz von der Strafe befreien.",
          en: "In Spain, a program like that can clear the company.",
          es: "En España, un programa así puede librar a la empresa de la pena.",
          fr: "En Espagne, un tel programme peut exempter l’entreprise de peine.",
          it: "In Spagna, un programma così può esentare l’azienda dalla pena.",
          pl: "W Hiszpanii taki program może uwolnić firmę od kary.",
          pt: "Em Espanha, um programa assim pode livrar a empresa da pena.",
        },
      },
    ],
    from: [
      PROGRAM,
      directive("art. 37(1)"),
      { article: "art. 31 bis.2 y 4", text: SPAIN_PENAL_CODE.id },
    ],
    line: [
      { for: { places: [{ country: "PT" }] }, words: FROM_50 },
      {
        for: { places: [{ country: "FR" }] },
        words: {
          de: "Ab 500 Beschäftigten und über 100 Millionen Euro Umsatz, allein oder in einem französischen Konzern",
          en: "From 500 employees and over €100 million in sales, alone or in a French group",
          es: "Desde 500 empleados y más de 100 millones de euros en ventas, sola o en un grupo francés",
          fr: "À partir de 500 salariés et de plus de 100 millions d’euros de chiffre d’affaires, seule ou dans un groupe français",
          it: "Da 500 dipendenti e oltre 100 milioni di euro di fatturato, da sola o in un gruppo francese",
          pl: "Od 500 pracowników i ponad 100 mln euro obrotu, samodzielnie lub w grupie francuskiej",
          pt: "A partir de 500 empregados e mais de 100 milhões de euros em vendas, sozinha ou num grupo francês",
        },
      },
    ],
    words: {
      de: "Kein EU-Gesetz schreibt diese Schulung vor. Kommt es zu einer Straftat, kann ein wirksames Programm gegen Korruption die Strafe der Firma senken. Die Länder haben bis zum 1. Juni 2028 Zeit, den größten Teil der neuen EU-Richtlinie umzusetzen. Für Dänemark gilt sie nicht.",
      en: "No European law orders this training. If a crime happens, a program against corruption that really works can lower the company’s penalty. Countries have until June 1, 2028 to bring in most of the new European directive. It doesn’t bind Denmark.",
      es: "Ninguna ley europea obliga a esta formación. Si ocurre un delito, un programa contra la corrupción que funcione de verdad puede reducir la pena de la empresa. Los países tienen hasta el 1 de junio de 2028 para aplicar la mayor parte de la nueva directiva europea. A Dinamarca no la obliga.",
      fr: "Aucune loi européenne n’impose cette formation. En cas d’infraction, un programme anticorruption vraiment efficace peut réduire la peine de l’entreprise. Les pays ont jusqu’au 1er juin 2028 pour appliquer l’essentiel de la nouvelle directive européenne. Elle ne lie pas le Danemark.",
      it: "Nessuna legge europea impone questa formazione. Se avviene un reato, un programma anticorruzione che funziona davvero può ridurre la pena dell’azienda. I Paesi hanno tempo fino al 1º giugno 2028 per applicare gran parte della nuova direttiva europea. Non vincola la Danimarca.",
      pl: "Żadne prawo UE nie nakazuje tego szkolenia. Jeśli dojdzie do przestępstwa, naprawdę działający program antykorupcyjny może zmniejszyć karę dla firmy. Kraje mają czas do 1 czerwca 2028 r. na wdrożenie większości nowej dyrektywy UE. Danii ona nie wiąże.",
      pt: "Nenhuma lei europeia obriga a dar esta formação. Se houver um crime, um programa contra a corrupção que funcione mesmo pode reduzir a pena da empresa. Os países têm até 1 de junho de 2028 para aplicar a maior parte da nova diretiva europeia, que não se aplica à Dinamarca.",
    },
  },
};
