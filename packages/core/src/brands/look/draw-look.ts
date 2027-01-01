import { type CompanyLook, type FontFile, type FontMetrics, type LookFace } from "./look-contract";

/** A typeface as a page asks for it. Where its files are kept never leaves the server. */
export type CompanyFont = {
  files: Pick<FontFile, "format" | "letters" | "weights">[];
  id: string;
  metrics: FontMetrics;
  name: string;
};

/**
 * Where a page gets a typeface's files. `page` answers anyone, with what the company's page wears
 * now. `team` answers its team, on its site and on zoonk.com, with every one it has.
 */
const FONT_PATHS = { page: "/look", team: "/api/company-fonts" } as const;

type Reader = keyof typeof FONT_PATHS;

export function drawFont({ files, id, metrics }: CompanyFont, reader: Reader) {
  return {
    files: files.map((file, index) => ({ ...file, url: `${FONT_PATHS[reader]}/${id}/${index}` })),
    id,
    metrics,
  };
}

type Fonts = { fonts: readonly CompanyFont[]; reader: Reader };

function drawFace<Face extends LookFace>(face: Face, { fonts, reader }: Fonts) {
  const { fontId, ...style } = face;
  const font = fonts.find(({ id }) => id === fontId);
  return { ...style, font: font ? drawFont(font, reader) : null };
}

/** The look with its typefaces' files, for the page's stylesheet and for a sample of it. */
export function drawLook({ look, ...fonts }: Fonts & { look: CompanyLook }) {
  return { ...look, text: drawFace(look.text, fonts), title: drawFace(look.title, fonts) };
}
