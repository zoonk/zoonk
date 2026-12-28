import { chunk } from "@zoonk/utils/chunk";
import { type DocumentProps, PrintDocument } from "../print-document";
import { QrCode } from "../qr-code";
import { type School } from "../school-header";

const CARDS_A_PAGE = 10;

type CutCard = {
  /** Where the code is typed, for whoever has no camera at hand. */
  address?: string;
  code: string;
  /** What tells them apart from someone of the same name, such as their number in the class. */
  detail?: string;
  name: string;
  /** What a camera reads in the square, such as the sign-in link. */
  scans: string;
};

type CutCardsProps = DocumentProps & {
  cards: readonly CutCard[];
  /** Its color shows in place of a crest it hasn't uploaded. */
  school: School & { color?: string | null; initials: string };
  title: string;
};

function Crest({ color, crest, initials }: CutCardsProps["school"]) {
  return crest ? (
    // oxlint-disable-next-line next/no-img-element -- Paper has no image service.
    <img alt="" data-slot="card-crest" src={crest} />
  ) : (
    <i aria-hidden="true" data-slot="card-crest" style={{ background: color ?? "black" }}>
      {initials}
    </i>
  );
}

function Card({
  card: { address, code, detail, name, scans },
  school,
}: {
  card: CutCard;
  school: CutCardsProps["school"];
}) {
  return (
    <li>
      <QrCode text={scans} />
      <div>
        <p>
          <Crest {...school} />
          <span>{school.name}</span>
        </p>
        <strong>{name}</strong>
        <div>
          {address && <small>{address}</small>}
          <p>
            {detail && <em>{detail}</em>}
            <b>{code}</b>
          </p>
        </div>
      </div>
    </li>
  );
}

/** Cards the size of a bank card, ten to a page and side by side, so one cut frees two edges. */
export function CutCards({ cards, school, title, ...document }: CutCardsProps) {
  return (
    <PrintDocument {...document} footer={null} kind="cut-cards">
      {chunk([...cards], CARDS_A_PAGE).map((page, index) => (
        <section key={page[0]?.code}>
          {index === 0 ? <h1>{title}</h1> : <h2>{title}</h2>}
          <ul>
            {page.map((card) => (
              <Card card={card} key={card.code} school={school} />
            ))}
          </ul>
        </section>
      ))}
    </PrintDocument>
  );
}
