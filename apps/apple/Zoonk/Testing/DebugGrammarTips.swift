#if DEBUG
  import SwiftUI

  /// `ZOONK_DEBUG_GALLERY=tip:<pt|es|zh|he|de|one|short|same|old>`, `summary`, `worked` or `unitTips`.
  struct DebugGrammarTip: View {
    let key: String

    static func handles(_ section: String) -> Bool {
      section.hasPrefix("tip:") || ["summary", "worked", "unitTips"].contains(section)
    }

    var body: some View {
      if key == "unitTips" {
        DebugUnitPlan(
          doneLeftOut: false,
          grammarTips: ["pt", "zh", "de", "old"].compactMap { Self.tips[$0] })
      } else {
        ScrollView {
          VStack(alignment: .leading, spacing: 24) {
            VStack(alignment: .leading, spacing: 20) {
              if key == "summary" {
                SummaryStepView(content: Self.summary)
              } else if key == "worked" {
                WorkedExampleStepView(
                  step: LessonStep(id: "worked", position: 0, content: .workedExample(Self.worked)),
                  content: Self.worked, shown: Self.worked.steps.count, part: .screen)
              } else {
                let content = Self.explanation(key.replacingOccurrences(of: "tip:", with: ""))
                ExplanationStepView(
                  step: LessonStep(id: "tip", position: 0, content: .explanation(content)),
                  content: content, part: .screen)
              }
            }
          }
          .taskColumn(alignment: .leading)
        }
        .bottomBar {
          StepBackButton(label: Text(verbatim: "Previous screen")) {}
          Button {
          } label: {
            Text(verbatim: "Continue")
          }
          .buttonStyle(.mainAction)
          .barMainAction()
        }
        .environment(\.isTaskScreen, true)
        .navigationBarTitleDisplayMode(.inline)
      }
    }

    static let tips: [String: String] = [
      "pt": """
      {"title":"Pedir algo com educação","text":"","tip":{"language":"en","steps":[
        {"text":"Comece o pedido com “Could you”","parts":[{"text":"Could you","mark":true},{"text":" repeat the question?"}],"translation":"Você poderia repetir a pergunta?"},
        {"text":"Depois, o verbo sem mudar nada","parts":[{"text":"Could you "},{"text":"speak","mark":true},{"text":" more slowly?"}],"translation":"Você poderia falar mais devagar?"},
        {"text":"Não coloque “to” antes do verbo","parts":[{"text":"Could you help me?"}],"translation":"Você poderia me ajudar?","mistake":"Could you to help me?"}]}}
      """,
      "es": """
      {"title":"Background and events in a story","text":"","tip":{"language":"es","steps":[
        {"text":"For a scene in progress, the imperfect","parts":[{"text":"Esperaba","mark":true},{"text":" el Metrobús"}],"translation":"I was waiting for the Metrobús"},
        {"text":"For what happened, the preterite","parts":[{"text":"Empezó","mark":true},{"text":" a llover"}],"translation":"It started to rain"}]}}
      """,
      "zh": """
      {"title":"Saying something is done with 了","text":"","tip":{"language":"zh","steps":[
        {"text":"Put 了 right after the verb","parts":[{"text":"我吃"},{"text":"了","mark":true},{"text":"饭"}],"romanization":"Wǒ chī le fàn","translation":"I ate"},
        {"text":"Ask with 了吗 at the end","parts":[{"text":"你吃饭"},{"text":"了吗","mark":true},{"text":"？"}],"romanization":"Nǐ chīfàn le ma?","translation":"Have you eaten?"},
        {"text":"To say you didn't, use 没, without 了","parts":[{"text":"我没吃饭"}],"romanization":"Wǒ méi chī fàn","translation":"I didn't eat","mistake":"我不吃了饭"}]}}
      """,
      "he": """
      {"title":"Saying where you live","text":"","tip":{"language":"he","steps":[
        {"text":"Use “גר” for a man","parts":[{"text":"אני "},{"text":"גר","mark":true},{"text":" בתל אביב"}],"romanization":"Ani gar be-Tel Aviv","translation":"I live in Tel Aviv"},
        {"text":"Use “גרה” for a woman","parts":[{"text":"אני "},{"text":"גרה","mark":true},{"text":" בחיפה"}],"romanization":"Ani gara be-Haifa","translation":"I live in Haifa"}]}}
      """,
      "de": """
      {"title":"Verbos com partícula","text":"","tip":{"language":"de","steps":[
        {"text":"Não esqueça a partícula no fim","parts":[{"text":"Ich "},{"text":"rufe","mark":true},{"text":" dich morgen "},{"text":"an","mark":true}],"translation":"Eu te ligo amanhã"},
        {"text":"A partícula vai para o fim da frase","parts":[{"text":"Ich rufe dich morgen an"}],"translation":"Eu te ligo amanhã","mistake":"Ich anrufe dich morgen"}]}}
      """,
      "one": """
      {"title":"Asking what someone's name is","text":"","tip":{"language":"en","steps":[
        {"text":"Ask with “What's your name?”","parts":[{"text":"What's","mark":true},{"text":" your name?"}],"translation":"Qual é o seu nome?"}]}}
      """,
      "short": """
      {"title":"Asking with “Is”","text":"","tip":{"language":"en","steps":[
        {"text":"Start the question with “Is”","parts":[{"text":"Is","mark":true},{"text":" it far?"}],"translation":"É longe?"},
        {"text":"The verb goes first","parts":[{"text":"Is","mark":true},{"text":" she at home?"}],"translation":"Ela está em casa?"}]}}
      """,
      "same": """
      {"title":"Pedir algo com educação","text":"","tip":{"language":"pt","steps":[
        {"text":"Comece com “Você poderia”","parts":[{"text":"Você poderia","mark":true},{"text":" repetir a pergunta?"}]},
        {"text":"Depois, o verbo no infinitivo","parts":[{"text":"Você poderia "},{"text":"falar","mark":true},{"text":" mais devagar?"}]}]}}
      """,
      "old": """
      {"title":"Pedir algo com educação","text":"Em inglês, um pedido educado começa com **Could you** e o verbo vem logo depois, sem *to*: `Could you help me?` (Você poderia me ajudar?)."}
      """,
    ]

    static func explanation(_ key: String) -> ExplanationContent {
      try! JSONDecoder().decode(
        ExplanationContent.self, from: Data((tips[key] ?? tips["pt"]!).utf8))
    }

    static let worked = try! JSONDecoder().decode(
      WorkedExampleContent.self,
      from: Data(
        """
        {"title":"Splitting a bill","problem":"Four friends share a dinner of **R$ 180** and leave a 10% tip. How much does each pay?",
          "steps":[{"text":"Work out the tip: 10% of R$ 180 is R$ 18."},
            {"text":"Add it to the bill: R$ 180 + R$ 18 = R$ 198."},
            {"text":"Split the total four ways.","math":"198 \\\\div 4 = 49.5"}],
          "result":"Each friend pays **R$ 49,50**."}
        """.utf8))

    static let summary = try! JSONDecoder().decode(
      SummaryContent.self,
      from: Data(
        """
        {"ideas":[{"text":"A polite request starts with **Could you**."},
          {"text":"The verb comes right after, as it is."},
          {"text":"Never put *to* between them."}]}
        """.utf8))
  }
#endif
