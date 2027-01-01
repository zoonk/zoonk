import SwiftUI
import ZoonkSchoolsAPI

struct CatchUpPage: SchoolPage {
  static let title = LocalizedStringResource(
    "What you missed", table: "Study",
    comment: "What a class did on the days a student wasn't at school.")

  var failureScreen: FailureScreen { .today }
  var screen: some View { CatchUpScreen() }
}

/// What the class did on each day they weren't here, in order, and what was on the board. What they've
/// done since is gone from it.
private struct CatchUpScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var opener = ItemOpener()

  private var day: Resource<StudentToday> { dependencies.today.student }

  private var missed: [SchoolSchemas.StudentDay.CatchUpPayloadPayload] {
    day.value?.day.catchUp ?? []
  }

  var body: some View {
    let title = String(localized: CatchUpPage.title)

    OwnPage(title, day, head: { _ in ThingHead(title, art: .kind(.missed)) }) { day in
      if missed.isEmpty {
        Section {
          HStack(spacing: 10) {
            DoneMark()
            Text(
              "You’re back with your class", tableName: "Study",
              comment: "A student who was away has done everything their class did.")
          }
          .typeStyle(.rowTitle)
          .listBlock()
        }
      }

      ForEach(missed, id: \.day) { missed in
        Section {
          if !missed.items.isEmpty {
            Doors {
              ForEach(missed.items, id: \.key) {
                ItemDoor(item: $0, languages: day.languages, opener: opener)
              }
            }
            .listRowSeparator(.hidden)
            .listBlock()
          }
          ForEach(missed.classes, id: \.sessionId) {
            MissedClassBoard(missed: $0, languages: day.languages)
              .listRowSeparator(.hidden)
              .listBlock()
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
private struct MissedClassBoard: View {
  let missed: SchoolSchemas.MissedClass
  let languages: [String]

  var body: some View {
    HStack(alignment: .top, spacing: 16) {
      ArtView(art: .own(missed.subject, picture: missed.picture, languages: languages), side: 56)
      VStack(alignment: .leading, spacing: 12) {
        Text(
          withSigns: missed.title
            ?? SchoolSubject.name(missed.subject.name.additionalProperties, in: languages)
        )
        .typeStyle(.rowTitle)
        .fixedSize(horizontal: false, vertical: true)

        if !missed.photos.isEmpty {
          BoardTiles {
            ForEach(missed.photos.enumerated(), id: \.element) { index, name in
              PhotoTile(
                path: "board-photos/\(missed.sessionId)/\(name)",
                label: HandedInFile.Kind.photo.label(index + 1), shape: .board)
            }
          }
        }
      }
      .frame(maxWidth: .infinity, minHeight: 56, alignment: .leading)
    }
  }
}
