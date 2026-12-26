import SwiftUI
import ZoonkSchoolsAPI

struct CatchUpPage: SchoolPage {
  static let title = LocalizedStringResource("While you were away", table: "Study")

  var failureScreen: FailureScreen { .today }
  var screen: some View { CatchUpScreen() }
}

/// What the class did on each day they weren't here, in order, and what was on the board. What they've
/// done since is gone from it.
private struct CatchUpScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var opener = ItemOpener()

  private var day: Resource<StudentToday> { dependencies.today.student }

  private var missed: [StudentToday.CatchUpPayloadPayload] {
    day.value?.catchUp ?? []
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
          ForEach(missed.classes, id: \.sessionId) {
            MissedClassRow(missed: $0, languages: day.languages)
          }
          ForEach(missed.items, id: \.key) { item in
            ItemRow(item: item, opener: opener, end: item.length)
          }
        } header: {
          SectionTitle(Text(verbatim: PlanDate.weekdayName(missed.day)))
        }
      }
    }
    .modifier(StartsFirst(first: missed.lazy.compactMap(\.items.first).first, opener: opener))
    .onVisitEnd { opener.leave() }
  }
}

private struct StartsFirst: ViewModifier {
  let first: StudentItem?
  let opener: ItemOpener

  func body(content: Content) -> some View {
    if let first {
      content.bottomBar {
        StartButton(item: first, opener: opener)
          .buttonStyle(.mainAction)
      }
    } else {
      content
    }
  }
}

/// A class with nothing to do about it: its topic, and what was on the board.
private struct MissedClassRow: View {
  @ScaledMetric(relativeTo: .body) private var markWidth = MarkColumnMetrics.width

  let missed: SchoolSchemas.MissedClass
  let languages: [String]

  var body: some View {
    let subject = SchoolSubject.name(missed.subject.name.additionalProperties, in: languages)

    VStack(alignment: .leading, spacing: 10) {
      ListRow(missed.title ?? subject) {
        SubjectGlyph(subject: SchoolSubject.color(of: missed.subject.key))
      }

      if !missed.photos.isEmpty {
        BoardTiles {
          ForEach(missed.photos.enumerated(), id: \.element) { index, name in
            PhotoTile(
              path: "board-photos/\(missed.sessionId)/\(name)",
              label: HandedInFile.Kind.photo.label(index + 1), shape: .board)
          }
        }
        .padding(.leading, markWidth + MarkColumnMetrics.gap)
      }
    }
  }
}

extension StudentItem {
  var length: String? {
    minutes.map { PlanDate.exactDuration(seconds: Int($0 * 60)) }
  }
}
