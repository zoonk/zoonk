import { type DocumentProps, PrintDocument } from "../print-document";
import { type School, SchoolHeader } from "../school-header";

type WeekClass = {
  className: string;
  day: string;
  id: string;
  isSkipped: boolean;
  /** Under its topic, such as that nobody planned it yet. */
  note: string | null;
  /** Its row. */
  time: string;
  title: React.ReactNode;
};

type WeekPlanProps = DocumentProps & {
  classes: readonly WeekClass[];
  /** `over` is what's on that day besides classes, such as a holiday or a fair. */
  days: readonly { date: string; name: string; over: readonly string[] }[];
  /** Such as whose week it is. */
  details: string[];
  school: School;
  /** In order. An empty one is for the classes nobody gave a time. */
  times: readonly { label: string; time: string }[];
  title: string;
  words: { time: string };
};

function Classes({ classes }: Pick<WeekPlanProps, "classes">) {
  return classes.map(({ className, id, isSkipped, note, title }) => (
    <p key={id}>
      <small>{className}</small>
      {isSkipped ? <s>{title}</s> : title}
      {note && <small>{note}</small>}
    </p>
  ));
}

/** A teacher's week on one table: a column for each day, a row for each time. */
export function WeekPlan({
  classes,
  days,
  details,
  school,
  times,
  title,
  words,
  ...document
}: WeekPlanProps) {
  return (
    <PrintDocument
      {...document}
      footer={[title, ...details, school.name].join(" · ")}
      kind="week-plan"
    >
      <SchoolHeader details={details} school={school} />
      <h1>{title}</h1>
      <table>
        <thead>
          <tr>
            <th scope="col">{words.time}</th>
            {days.map(({ date, name, over }) => (
              <th key={date} scope="col">
                {name}
                {over.map((one) => (
                  <small key={one}>{one}</small>
                ))}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {times.map(({ label, time }) => (
            <tr key={time}>
              <th scope="row">{label}</th>
              {days.map(({ date }) => (
                <td key={date}>
                  <Classes
                    classes={classes.filter((one) => one.day === date && one.time === time)}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </PrintDocument>
  );
}
