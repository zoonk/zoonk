import SwiftUI
import ZoonkSchoolsAPI

struct CatchUpPage: SchoolPage {
  static let title = LocalizedStringResource("While you were away", table: "Study")

  var failureScreen: FailureScreen { .today }
  var screen: some View { CatchUpScreen() }
}

/// What the class did on each day they weren't here, in order. What they've done since is gone from
/// it.
private struct CatchUpScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var opener = ItemOpener()

  private var day: Resource<StudentToday> { dependencies.today.student }

  private var missed: [StudentToday.CatchUpPayloadPayload] {
    (day.value?.catchUp ?? []).filter { !$0.items.isEmpty }
  }

  var body: some View {
    OwnPage(String(localized: CatchUpPage.title), day) { day in
      if missed.isEmpty {
        AllDone(
          words: LocalizedStringResource(
            "You’re back with your class", table: "Study",
            comment: "A student who was away has done everything their class did."))
      }

      ForEach(missed, id: \.day) { missed in
        Section {
          ForEach(missed.items, id: \.key) { item in
            ItemRow(item: item, opener: opener, end: item.length)
          }
        } header: {
          SectionTitle(Text(verbatim: PlanDate.weekdayName(missed.day)))
        }
      }
    }
    .bottomBar {
      if let first = missed.first?.items.first {
        StartButton(item: first, opener: opener)
          .buttonStyle(.mainAction)
      }
    }
    .onVisitEnd { opener.leave() }
  }
}

extension StudentItem {
  var length: String? {
    minutes.map { PlanDate.exactDuration(seconds: Int($0 * 60)) }
  }
}
