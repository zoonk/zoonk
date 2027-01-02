import { WritingSheet } from "../documents/writing-sheet";
import { BRAZIL_SCHOOL, type Sample } from "./schools";

export const writingSheet: Sample = {
  items: [
    {
      content: (
        <WritingSheet
          details={["6º ano", "EF67LP30"]}
          id="escrita"
          lang="pt-BR"
          paper="a4"
          request="Uma coisa comum aparece num lugar onde ela não deveria estar. Escreva a história de quem a encontrou, para a turma do 5º ano ler."
          school={BRAZIL_SCHOOL}
          texts={[
            {
              author: null,
              text: "O guarda-chuva estava aberto no meio da quadra, e não chovia fazia um mês.\n\nRavi olhou para um lado e para o outro. Ninguém. Quando ele se abaixou para pegar o cabo, alguma coisa puxou do outro lado.",
              title: "O guarda-chuva da quadra",
            },
            {
              author: "Autora Inventada",
              text: "Era uma vez uma porta que só abria para quem não tinha pressa.",
              title: "A porta",
            },
          ]}
          title="Fora do lugar"
        />
      ),
      id: "escrita",
    },
  ],
  lang: "pt-BR",
  name: "2-writing-brazil",
  title: "Fora do lugar",
};
