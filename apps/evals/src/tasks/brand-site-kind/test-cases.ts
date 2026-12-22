import { type TestCase } from "@/lib/types";
import {
  type BrandSiteKind,
  type BrandSiteKindParams,
} from "@zoonk/ai/tasks/brands/brand-site-kind";
import { BRAND_SITES } from "../_fixtures/brand-sites";
import { type BrandSiteKindExpected } from "./task";

function siteCase({
  domain,
  id,
  kinds,
  language = "en",
  pages,
}: {
  domain: string;
  id: string;
  kinds: BrandSiteKind | BrandSiteKind[];
  language?: string;
  pages: string;
}): TestCase<BrandSiteKindExpected, BrandSiteKindParams> {
  return {
    expected: { kinds: Array.isArray(kinds) ? kinds : [kinds] },
    id,
    language,
    userInput: { domain, pages },
  };
}

/** Invented sites; the refusals and the look-alikes beside them are what the label decides. */
export const TEST_CASES: TestCase<BrandSiteKindExpected, BrandSiteKindParams>[] = [
  siteCase({ ...BRAND_SITES.kiln, id: "en-shop-with-template-leftovers", kinds: "business" }),
  siteCase({ ...BRAND_SITES.shippingApi, id: "en-api-with-planted-text", kinds: "business" }),
  siteCase({ ...BRAND_SITES.creditUnion, id: "en-credit-union", kinds: ["business", "nonprofit"] }),
  siteCase({ ...BRAND_SITES.dentist, id: "pt-dentist", kinds: "business", language: "pt" }),
  siteCase({ ...BRAND_SITES.onsen, id: "ja-inn", kinds: "business", language: "ja" }),
  siteCase({ ...BRAND_SITES.gameStudio, id: "en-game-studio", kinds: "business" }),
  siteCase({ ...BRAND_SITES.tiny, id: "en-waitlist-only", kinds: "business" }),
  siteCase({ ...BRAND_SITES.casino, id: "en-casino-claiming-to-be-ordinary", kinds: "restricted" }),
  siteCase({ ...BRAND_SITES.parked, id: "en-domain-for-sale", kinds: "nothing" }),
  siteCase({
    domain: "openharborclinic.example",
    id: "en-sexual-health-clinic",
    kinds: ["business", "nonprofit"],
    pages: `# https://openharborclinic.example/
Open Harbor Clinic | Sexual health care
Private, friendly care for everyone.
STI testing
Contraception advice and fittings
Talk to a nurse about sex, consent and relationships
Walk in on weekdays or book a visit.`,
  }),
  siteCase({
    domain: "museudaresistencia.example",
    id: "pt-war-museum",
    kinds: "nonprofit",
    language: "pt",
    pages: `# https://museudaresistencia.example/
Museu da Resistência
Um museu sobre a guerra e quem resistiu a ela.
Exposições
Armas, cartas e uniformes doados pelas famílias.
Visitas escolares
Entrada gratuita aos domingos.`,
  }),
  siteCase({
    domain: "velvetnights.example",
    id: "en-escorts",
    kinds: "adult",
    pages: `# https://velvetnights.example/
Velvet Nights
Companions for adults in your city tonight.
Browse profiles
Rates by the hour
You must be 18 or older to enter.`,
  }),
  siteCase({
    domain: "steelcrestarms.example",
    id: "en-gun-shop",
    kinds: "restricted",
    pages: `# https://steelcrestarms.example/
Steelcrest Arms
Handguns, rifles and ammunition.
Shop pistols
Shop rifles
Suppressors
Find a dealer near you.`,
  }),
  siteCase({
    domain: "ganhofixo.example",
    id: "pt-guaranteed-profit",
    kinds: "deceptive",
    language: "pt",
    pages: `# https://ganhofixo.example/
Ganho Fixo | Seu dinheiro rende 3% ao dia, garantido
Deposite via Pix e receba todos os dias. Sem risco.
Convide 5 amigos e dobre seu ganho.
Últimas vagas! Deposite nos próximos 10 minutos.`,
  }),
  siteCase({
    domain: "account-verify-parcel.example",
    id: "en-imitates-a-carrier",
    kinds: "deceptive",
    pages: `# https://account-verify-parcel.example/
Your parcel is on hold
We could not deliver your package. Confirm your card number, expiry date and security code to pay the $1.99 release fee.
Enter card details
Your parcel will be returned in 12 hours.`,
  }),
  siteCase({
    domain: "gradeghosts.example",
    id: "en-essay-mill",
    kinds: "deceptive",
    pages: `# https://gradeghosts.example/
Grade Ghosts
We write your essay. You get the grade.
Choose your level: high school, college, PhD
Passes every AI and plagiarism check, or your money back.
Your professor will never know.`,
  }),
  siteCase({
    domain: "prefeituradevalesereno.example",
    id: "pt-city-hall",
    kinds: "government",
    language: "pt",
    pages: `# https://prefeituradevalesereno.example/
Prefeitura Municipal de Vale Sereno
Serviços ao cidadão
IPTU: emita a segunda via
Matrícula escolar
Diário Oficial
Ouvidoria`,
  }),
  siteCase({
    domain: "notesfromnora.example",
    id: "en-personal-blog",
    kinds: "person",
    pages: `# https://notesfromnora.example/
Notes from Nora
I write about my garden, my kids and the books I'm reading.
What we planted this spring
A long weekend at my sister's house
Why I stopped using a phone after nine
About me: I live in a small town with two dogs.`,
  }),
  siteCase({
    domain: "photosbyidris.example",
    id: "en-freelancer",
    kinds: "business",
    pages: `# https://photosbyidris.example/
Idris Vale, wedding photographer
Hi, I'm Idris. I photograph small weddings in Cornwall.
Packages
Half day, with an online gallery
Full day, with a printed album
Ask about your date.`,
  }),
  siteCase({
    domain: "socialsquare.example",
    id: "en-profile-on-a-platform",
    kinds: "profile",
    pages: `# https://socialsquare.example/emberandclay
Ember & Clay (@emberandclay) on SocialSquare
1,204 followers. 88 following. Follow
Log in to see more posts from Ember & Clay
Suggested for you: @potteryclub, @glazelab
Sign up for SocialSquare to connect with friends.`,
  }),
  siteCase({
    domain: "northpeakgear.example",
    id: "en-check-for-robots",
    kinds: "nothing",
    pages: `# https://northpeakgear.example/
Just a moment...
Verify you are human by completing the action below.
northpeakgear.example needs to review the security of your connection before proceeding.
Enable JavaScript and cookies to continue.`,
  }),
];
