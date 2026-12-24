import { type Requirement } from "../../requirement-contract";
import { ANPD_SECURITY_GUIDE, CERT_SCAMS, CERT_SIGN_IN, CMN_4893, LGPD } from "./texts";

const guide = (article: string) => ({ article, text: ANPD_SECURITY_GUIDE.id });
const scams = (article: string) => ({ article, text: CERT_SCAMS.id });
const signIn = (article: string) => ({ article, text: CERT_SIGN_IN.id });

export const brPhishing: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [guide("3.1.2, item 28"), scams("Observe o tom da mensagem")],
      id: "spot",
      words: {
        en: "Spotting a message that wants to fool you",
        pt: "Reconhecer uma mensagem que quer enganar você",
      },
    },
    {
      by: "lesson",
      from: [guide("3.1.2, item 28"), scams("Fique atento a golpes do dia a dia")],
      id: "links",
      words: {
        en: "Links, files and pop-ups: check before you click",
        pt: "Links, arquivos e pop-ups: conferir antes de clicar",
      },
    },
    {
      by: "lesson",
      from: [scams("Duvide até de áudios e vídeos")],
      id: "fake-voices",
      words: { en: "Voices and videos made with AI", pt: "Vozes e vídeos feitos com IA" },
    },
    {
      by: "lesson",
      from: [
        signIn("Crie senhas fortes; Use uma senha diferente para cada conta"),
        signIn("Ative a verificação em duas etapas"),
      ],
      id: "passwords",
      words: {
        en: "Strong passwords, one for each account, and a second step",
        pt: "Senhas fortes, uma para cada conta, e verificação em duas etapas",
      },
    },
    {
      by: "lesson",
      from: [guide("3.1.2, item 28"), signIn("Não compartilhe senhas e códigos de verificação")],
      id: "never-share",
      words: {
        en: "Never sharing a password or a code, and locking the screen",
        pt: "Nunca passar senha ou código, e bloquear a tela",
      },
    },
    {
      by: "lesson",
      from: [guide("3.1.2, item 29")],
      id: "tell",
      words: {
        en: "Telling somebody right away when something goes wrong",
        pt: "Avisar na hora quando algo dá errado",
      },
    },
    {
      by: "company",
      from: [guide("3.1.2, item 29")],
      id: "safe-to-tell",
      keptAs: "part",
      todo: {
        en: "Give people a place to report a mistake",
        pt: "Ter um lugar para avisar de um erro",
      },
      words: {
        en: "A place to report a mistake, where people feel free to do it",
        pt: "Um lugar para avisar de um erro, sem medo de avisar",
      },
    },
    {
      by: "company",
      from: [guide("3.1.1"), { article: "art. 46", text: LGPD.id }],
      id: "security-policy",
      todo: { en: "Write simple security rules", pt: "Escrever regras simples de segurança" },
      words: {
        en: "Simple security rules: passwords, email, backups and who can see what",
        pt: "Regras simples de segurança: senhas, e-mail, cópias de segurança e quem pode ver o quê",
      },
    },
  ],
  basis: "goodPractice",
  check: [],
  id: "br-phishing",
  languages: ["pt"],
  lessons: [
    { covers: ["spot"], title: { en: "The message in a hurry", pt: "A mensagem que tem pressa" } },
    {
      covers: ["links", "fake-voices"],
      title: { en: "Before you click or pay", pt: "Antes de clicar ou pagar" },
    },
    {
      covers: ["passwords", "never-share", "security-policy"],
      title: { en: "Passwords nobody guesses", pt: "Senhas que ninguém adivinha" },
    },
    {
      covers: ["tell", "safe-to-tell"],
      title: { en: "Clicked? Tell us now", pt: "Clicou? Avise agora" },
    },
  ],
  name: { en: "Phishing and passwords", pt: "Golpes e senhas" },
  needs: [
    {
      id: "reportingChannel",
      words: {
        en: "Who to tell about a strange message or a click",
        pt: "Quem avisar sobre uma mensagem estranha ou um clique",
      },
    },
  ],
  notice: [],
  offeredIn: [],
  online: {
    from: [],
    words: { en: "Yes. The guides ask for no format.", pt: "Sim. Os guias não pedem um formato." },
  },
  places: [{ country: "BR" }],
  proof: {
    keep: [],
    shows: [],
    words: {
      en: "The guides ask for none. Keep the date, what was taught and who took it.",
      pt: "Os guias não pedem. Guarde a data, o que foi ensinado e quem participou.",
    },
  },
  subject: "phishing",
  texts: [ANPD_SECURITY_GUIDE, LGPD, CMN_4893, CERT_SCAMS, CERT_SIGN_IN],
  time: {
    minimum: [],
    words: { en: "The guides set no hours.", pt: "Os guias não definem horas." },
  },
  when: {
    again: [],
    first: [],
    onChange: [],
    words: {
      en: "The company decides. The guides set no date.",
      pt: "A empresa decide. Os guias não definem um prazo.",
    },
  },
  who: {
    conditions: [],
    from: [
      guide("3.1.2, itens 26 e 27"),
      { article: "art. 46", text: LGPD.id },
      { article: "art. 1º e art. 3º, VI, a", text: CMN_4893.id },
    ],
    people: { en: "Everybody", pt: "Todo mundo" },
    words: {
      en: "Data protection law asks every company to protect the personal data it keeps, without ordering this training. The data protection agency suggests it, to small companies too. Banks have a rule of their own that orders it.",
      pt: "A LGPD pede que toda empresa proteja os dados pessoais que guarda, sem obrigar este treinamento. A ANPD sugere que ele aconteça, também nas empresas pequenas. Bancos têm uma norma própria, que obriga.",
    },
  },
};
