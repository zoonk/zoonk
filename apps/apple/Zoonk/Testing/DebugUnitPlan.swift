#if DEBUG
  import SwiftUI

  /// A unit whose plan holds three of its ten lessons, one of them set aside, to look at the lesson
  /// list without an account in that state.
  struct DebugUnitPlan: View {
    let doneLeftOut: Bool
    /// Each a grammar tip's JSON.
    var grammarTips: [String] = []

    var body: some View {
      if let unit {
        LanguageUnitContent(unit: unit, isCurrentUnit: true)
          .barTitleAfterHero(unit.unit.title)
      }
    }

    private var unit: LanguageUnit? {
      let plans = [
        "planned", "planned", "planned", "notPlanned", "notPlanned", "notPlanned", "notPlanned",
        "notPlanned", "notPlanned", "notPlanned",
      ]
      let titles = [
        "Electricity limits", "Heating costs", "Water and sewage", "Internet plans",
        "Building fees", "Gas bills", "Splitting bills", "Reading a meter", "Late payments",
        "Moving out",
      ]
      let lessons = zip(plans, titles).enumerated().map { index, lesson in
        let done = index < 2 || (doneLeftOut && index == 4)
        return """
          {"done":\(done),"lessonId":"l\(index)","minutes":6,"plan":"\(lesson.0)",
           "state":"\(done ? "done" : "upcoming")","title":"\(lesson.1)","written":true}
          """
      }
      let json = """
        {"canTestOut":false,"conversation":{"character":null,"defaultMinutes":5,"minutes":[5],
          "paused":false,"plusMinutes":[],"limit":null},
         "goalId":"g","grammarTips":[\(grammarTips.joined(separator: ","))],"lessons":[\(lessons.joined(separator: ","))],
         "mistakes":[],"pattern":null,"pronunciation":null,"summaries":[],
         "unit":{"chapterId":"c","description":null,"levelRange":"A2","nextChapterId":null,"objectives":[],"position":6,
           "title":"Running costs beyond rent"},
         "words":null}
        """
      return try? JSONDecoder().decode(LanguageUnit.self, from: Data(json.utf8))
    }
  }
#endif
