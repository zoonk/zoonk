import { type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import { ANPD_SECURITY_GUIDE, CERT_SCAMS, CERT_SIGN_IN, CMN_4893, LGPD } from "./texts/data";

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
  asksMore: { kind: "notRead" },
  basis: "goodPractice",
  before: [silent(ANPD_SECURITY_GUIDE)],
  check: [],
  cost: [
    {
      from: [
        { article: "art. 46", text: LGPD.id },
        { article: "art. 52", text: LGPD.id },
      ],
      kind: "says",
      words: {
        en: "For most companies, nothing for not giving this course. One that doesn’t protect people’s data can get a warning, or a fine of up to 2% of what the company makes in Brazil, up to R$ 50 million for each violation.",
        pt: "Para a maioria das empresas, nada por não dar este treinamento. A que não protege os dados das pessoas pode levar advertência, ou multa de até 2% do faturamento no Brasil, no máximo R$ 50 milhões por infração.",
      },
    },
  ],
  groups: [
    {
      again: [{ kind: "silent", read: [ANPD_SECURITY_GUIDE.id] }],
      first: [{ kind: "silent", read: [ANPD_SECURITY_GUIDE.id] }],
      from: [
        guide("3.1.2, itens 26 e 27"),
        { article: "art. 46", text: LGPD.id },
        { article: "art. 1º e art. 3º, VI, a", text: CMN_4893.id },
      ],
      holds: [silent(ANPD_SECURITY_GUIDE)],
      id: "everybody",
      isEveryone: true,
      lasts: [{ kind: "silent", read: [ANPD_SECURITY_GUIDE.id] }],
      starts: [silent(ANPD_SECURITY_GUIDE)],
      who: { en: "Everybody", pt: "Todo mundo" },
    },
  ],
  id: "br-phishing",
  languages: ["pt"],
  lessons: [
    {
      covers: ["spot"],
      picture: "stopwatch",
      title: { en: "The message in a hurry", pt: "A mensagem que tem pressa" },
    },
    {
      covers: ["links", "fake-voices"],
      picture: "hand cursor",
      title: { en: "Before you click or pay", pt: "Antes de clicar ou pagar" },
    },
    {
      covers: ["passwords", "never-share", "security-policy"],
      picture: "key",
      title: { en: "Passwords nobody guesses", pt: "Senhas que ninguém adivinha" },
    },
    {
      covers: ["tell", "safe-to-tell"],
      picture: "megaphone",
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
  online: [{ kind: "silent", read: [ANPD_SECURITY_GUIDE.id] }],
  places: [{ country: "BR" }],
  proof: {
    keepFor: [{ kind: "silent", read: [ANPD_SECURITY_GUIDE.id] }],
    keeps: [{ kind: "silent", read: [ANPD_SECURITY_GUIDE.id] }],
  },
  subject: "phishing",
  texts: [ANPD_SECURITY_GUIDE, LGPD, CMN_4893, CERT_SCAMS, CERT_SIGN_IN],
  who: {
    from: [
      guide("3.1.2, itens 26 e 27"),
      { article: "art. 46", text: LGPD.id },
      { article: "art. 1º e art. 3º, VI, a", text: CMN_4893.id },
    ],
    words: {
      en: "Data protection law asks every company to protect the personal data it keeps, without ordering this training. The data protection agency suggests it, to small companies too. Banks and others the Central Bank licenses have a rule of their own that orders training in cyber security, without naming phishing.",
      pt: "A LGPD pede que toda empresa proteja os dados pessoais que guarda, sem obrigar este treinamento. A ANPD sugere que ele aconteça, também nas empresas pequenas. Bancos e outras instituições autorizadas pelo Banco Central têm uma norma própria, que obriga a treinar em segurança cibernética, sem falar em golpes.",
    },
  },
};
