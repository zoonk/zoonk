import { type DocumentProps, PrintDocument } from "../print-document";
import { QrCode } from "../qr-code";
import { type School } from "../school-header";

type CutCardsProps = DocumentProps & {
  cards: {
    code: string;
    name: string;
    /** What a camera reads in the square, such as the sign-in link. */
    scans: string;
  }[];
  school: School;
  title: string;
};

/** Cards the size of a bank card, side by side so one cut frees two edges. */
export function CutCards({ cards, school, title, ...document }: CutCardsProps) {
  return (
    <PrintDocument {...document} footer={`${school.name} · ${title}`} kind="cut-cards">
      <h1>{title}</h1>
      <ul>
        {cards.map(({ code, name, scans }) => (
          <li key={code}>
            <QrCode text={scans} />
            <p>
              <span>{school.name}</span>
              <strong>{name}</strong>
              <b>{code}</b>
            </p>
          </li>
        ))}
      </ul>
    </PrintDocument>
  );
}
