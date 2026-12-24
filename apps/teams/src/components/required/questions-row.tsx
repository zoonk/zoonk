import { getCompanyPath } from "@/lib/company-paths";
import { getQuestionsToMe } from "@/lib/required-reads";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { MessageCircleQuestionIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** Questions nobody else can see, on the page of whoever was asked. Gone once they're answered. */
export async function QuestionsRow({ params }: { params: Promise<{ company: string }> }) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);
  const { questions } = await getQuestionsToMe(company);
  const waiting = questions.filter(({ answer }) => !answer).length;

  return (
    waiting > 0 && (
      <ListGroup>
        <ListRowLink href={getCompanyPath(company, "/questions")}>
          <ListRowIcon>
            <MessageCircleQuestionIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>
              {t({
                description: "Row that opens the questions colleagues sent to whoever is reading.",
                message: "Questions for you",
              })}
            </ListRowTitle>
          </ListRowContent>
          <ListRowTrailing>{waiting}</ListRowTrailing>
        </ListRowLink>
      </ListGroup>
    )
  );
}
