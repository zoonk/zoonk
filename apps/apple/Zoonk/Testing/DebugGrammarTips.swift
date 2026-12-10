#if DEBUG
  import SwiftUI

  /// `ZOONK_DEBUG_GALLERY=tip:pt` opens a language lesson's grammar tip as the player draws it: `pt`
  /// English for a Portuguese reader with a mistake, `es`, `zh` with pinyin, `he`, `de` with two
  /// marks, `same` with no translation (sameLanguage) and `old`, a tip written before steps.
  /// `=summary` opens a lesson's summary, and `=unitTips` a unit with some of them as its grammar tips.
  struct DebugGrammarTip: View {
    let key: String

    static func handles(_ section: String) -> Bool {
      section.hasPrefix("tip:") || section == "summary" || section == "unitTips"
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
        {"text":"Don't put 了 before the verb","parts":[{"text":"我吃了饭"}],"romanization":"Wǒ chī le fàn","translation":"I ate","mistake":"我了吃饭"}]}}
      """,
      "he": """
      {"title":"Saying where you live","text":"","tip":{"language":"he","steps":[
        {"text":"Use “גר” for a man","parts":[{"text":"אני "},{"text":"גר","mark":true},{"text":" בתל אביב"}],"translation":"I live in Tel Aviv"},
        {"text":"Use “גרה” for a woman","parts":[{"text":"אני "},{"text":"גרה","mark":true},{"text":" בחיפה"}],"translation":"I live in Haifa"}]}}
      """,
      "de": """
      {"title":"Verbos com partícula","text":"","tip":{"language":"de","steps":[
        {"text":"Não esqueça a partícula no fim","parts":[{"text":"Ich "},{"text":"rufe","mark":true},{"text":" dich morgen "},{"text":"an","mark":true}],"translation":"Eu te ligo amanhã"},
        {"text":"A partícula vai para o fim da frase","parts":[{"text":"Ich rufe dich morgen an"}],"translation":"Eu te ligo amanhã","mistake":"Ich anrufe dich morgen"}]}}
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
