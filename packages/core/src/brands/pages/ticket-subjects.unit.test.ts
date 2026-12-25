import { describe, expect, it } from "vitest";
import { ticketSubjects } from "./ticket-subjects";

function read(...lines: string[]) {
  const sample = ticketSubjects(lines.join("\n"));
  return sample?.tickets.map((ticket) => ticket.text) ?? null;
}

describe(ticketSubjects, () => {
  it("keeps what the problem is in any language or letter case", () => {
    expect(
      read(
        "Ticket ID,Requester,Subject",
        "1,Ana Souza,Cannot Download My Invoice",
        "2,Mei Lin,REFUND NOT RECEIVED",
        "3,Tom Hartley,Integration with QuickBooks fails",
        "4,Jo Diaz,How do I turn on 2FA?",
      ),
    ).toStrictEqual([
      "Cannot Download My Invoice",
      "REFUND NOT RECEIVED",
      "Integration with QuickBooks fails",
      "How do I turn on 2FA?",
    ]);

    expect(
      read(
        "Betreff;Kunde",
        "Rechnung für März fehlt, bitte neu senden;Jonas Weber",
        "Wie ändere ich die Lieferadresse?;Lena",
      ),
    ).toStrictEqual([
      "Rechnung für März fehlt, bitte neu senden",
      "Wie ändere ich die Lieferadresse?",
    ]);
  });

  it("leaves out who asked, their contacts and their numbers", () => {
    expect(
      read(
        "subject,requester_name,requester_email",
        "Order 44321 for Maria Lopes never came,Maria Lopes,maria@papertrail.test",
        "maria: change my phone to 555-0134,Maria Lopes,maria@papertrail.test",
        "See https://papertrail.test/u/maria or mail maria@papertrail.test,Maria Lopes,",
      ),
    ).toStrictEqual(["Order for never came", ": change my phone to", "See or mail"]);

    expect(
      read("件名,お客様名", "田中様の配送先を変更したい,田中 太郎", "請求書が届きません,佐藤 花"),
    ).toStrictEqual(["様の配送先を変更したい", "請求書が届きません"]);
  });

  it.each([
    ["Requester", "สมชาย", "คุณสมชายขอคืนเงิน", "คุณ ขอคืนเงิน"],
    ["Requester", "ສົມໄຊ", "ທ່ານສົມໄຊຂໍເງິນຄືນ", "ທ່ານ ຂໍເງິນຄືນ"],
    ["Requester", "ដារ៉ា", "លោកដារ៉ាសុំលុយវិញ", "លោក សុំលុយវិញ"],
    ["Requester", "သီတာ", "မသီတာငွေပြန်အမ်းရန်", "မ ငွေပြန်အမ်းရန်"],
    ["Requester", "김 민수", "김민수님의 환불 요청", "님의 환불 요청"],
    ["Requester", "林 花子", "林様の注文を変更したい", "様の注文を変更したい"],
    ["Requester", "王 伟", "王 伟申请退款", "申请退款"],
    ["Requester", "けん", "けんさんの注文", "さんの注文"],
    ["Requester", "リン", "リンクが開かない", "リンクが開かない"],
    ["Requester", "Maria Lopes", "Mariaさんの注文", "さんの注文"],
    ["Requester", "José Prado", "Jose cannot sign in", "cannot sign in"],
    ["Requester", "ΝΙΚΟΣ", "Νικος ζητά επιστροφή", "ζητά επιστροφή"],
    ["Requester", "@maria", "Maria needs a refund", "needs a refund"],
    ["Canal de contato", "WhatsApp", "WhatsApp não conecta", "WhatsApp não conecta"],
    ["Nachname", "Weber", "Rechnung an Weber fehlt", "Rechnung an fehlt"],
  ])("leaves out a name the %s column writes as %s", (column, name, subject, text) => {
    expect(read(`${column},Subject`, `${name},${subject}`)).toStrictEqual([text]);
  });

  it("reads a plain list, and nothing from a file whose subjects it can't tell apart", () => {
    expect(read("Invoice is late", "Where is my order?")).toStrictEqual([
      "Invoice is late",
      "Where is my order?",
    ]);

    expect(read("id,notes", "1,They called about their divorce")).toBeNull();
  });
});
