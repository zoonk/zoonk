import { type FacePerson } from "@zoonk/learn/_components/person-face";

/** Flat portraits, so the wall has photos among its initials. */
function portrait({ back, hair, skin }: { back: string; hair: string; skin: string }): string {
  const drawing = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${back}"/><path d="M26 46c0-20 10-29 24-29s24 9 24 29v24H26z" fill="${hair}"/><path d="M14 104c0-24 16-33 36-33s36 9 36 33z" fill="#d9675b"/><path d="M41 60h18v13c0 5-4 9-9 9s-9-4-9-9z" fill="${skin}"/><ellipse cx="50" cy="47" rx="17" ry="20" fill="${skin}"/><path d="M31 42c4-14 14-17 21-16 9 0 15 6 17 16-14 0-22-3-38 0z" fill="${hair}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(drawing)}`;
}

const PHOTOS = [
  portrait({ back: "#e1ebe8", hair: "#3a231a", skin: "#d39c72" }),
  portrait({ back: "#e4e6f1", hair: "#8a4b2a", skin: "#f2cfae" }),
  portrait({ back: "#efe7d3", hair: "#20161a", skin: "#8a5a3c" }),
];

const NAMES = [
  "Carla Nunes",
  "Daniel Cho",
  "Hugo Prado",
  "Ivy Stone",
  "Marcus Lane",
  "Tessa Quinn",
  "Bruno Vidal",
  "Nina Park",
  "Aisha Bello",
  "Maximiliane Schwarzenberger-Hohenstein",
  "Leo Rossi",
  "Grace Okafor",
  "Noah Fischer",
  "Ruth Adler",
  "Yuki 田中",
];

const MOST = 60;
/** One in three has a photo. */
const PHOTO_EVERY = 3;

const JOINING_FROM = 5;
const JOINING = 2;

export const PEOPLE: readonly FacePerson[] = Array.from({ length: MOST }, (_, index) => ({
  id: `person-${index}`,
  image: index % PHOTO_EVERY === 0 ? PHOTOS[(index / PHOTO_EVERY) % PHOTOS.length] : null,
  name: NAMES[index % NAMES.length] ?? "Ana Souza",
}));

/** Tessa and Bruno. */
export const JOINERS = PEOPLE.slice(JOINING_FROM, JOINING_FROM + JOINING);
