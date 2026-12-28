import SwiftUI
import ZoonkSchoolsAPI

/// Everyone this person is writing with, the last one first. A dot is something they haven't read.
struct MessagesScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let person: SchoolPerson

  var body: some View {
    let store = dependencies.talks

    Group {
      switch store.talks.state {
      case .loaded(let talks):
        let isSeveral = Set(talks.map(\.schoolId)).count > 1

        PlacePage(.messages, action: { StartWriting() }) {
          Section {
            ForEach(talks, id: \.id) { talk in
              let school = person.schools.first { $0.id == talk.schoolId }

              Button {
                if talk.audience == nil {
                  router.open(TalkPage(deliveryID: talk.id))
                } else {
                  router.open(SentMessagePage(deliveryID: talk.id))
                }
              } label: {
                TalkRow(
                  talk: talk, about: talk.children, school: school, saysSchool: isSeveral,
                  timeZone: school?.timeZone ?? "UTC"
                )
                .disclosureChevron()
              }
              .tint(.primary)
            }
          }
        }
      case .empty:
        StateMessage {
          Label {
            Text("No messages yet", tableName: "Messages")
          } icon: {
            Image(systemName: "bubble")
          }
        } description: {
          EmptyView()
        } actions: {
          StartWriting()
        }
        .lonePage()
        .barTitleAfterHero(title)
      case .failed: PageNotRead(store.talks).barTitleAfterHero(title)
      case .idle, .loading: PageLoading().barTitleAfterHero(title)
      }
    }
    .loads(store.talks)
  }

  private var title: String { String(localized: SchoolPlace.messages.title) }
}

/// One talk: with whom, about what, and the last thing said in it.
struct TalkRow: View {
  @Environment(\.stacksContent) private var isStacked

  let talk: ListedTalk
  /// After who it's with: the children, or on a child's page what they teach.
  let about: [String]
  var school: SchoolHere?
  /// Whose school it is, where the list has several.
  var saysSchool = false
  let timeZone: String

  var body: some View {
    AccessibilityStack(spacing: 12, stackedSpacing: 8) {
      Who(talk: talk, school: school)

      VStack(alignment: .leading, spacing: 2) {
        title
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))
          .lineLimit(isStacked ? nil : 2)

        LastWords(talk: talk)

        if saysSchool, talk.name != nil { SchoolLine(school: school, isInRow: true) }
      }
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)

      LastWhen(talk: talk, timeZone: timeZone)
    }
  }

  private var title: Text {
    let name = talk.audience.map { audience($0.value1) } ?? talk.name ?? school?.name ?? ""
    var words = AttributedString(name)

    if !about.isEmpty {
      var after = AttributedString(" · \(about.formatted(.list(type: .and).locale(.appLanguage)))")
      after.foregroundColor = Color.mutedForeground
      words += after
    }

    return Text(words)
  }

  /// "All of 7B", "15 in 7B", or everyone.
  private func audience(_ audience: MessageAudience) -> String {
    guard let className = audience.className else {
      return String(
        localized: "Whole school", table: "Messages",
        comment: "A message went to every family of the school.")
    }

    return audience.isAll
      ? String(
        localized: "All of \(className)", table: "Messages",
        comment: "A message went to every family of one class, such as 7B.")
      : String(
        localized: "\(audience.count) in \(className)", table: "Messages",
        comment: "A message went to the families of some students of one class, such as 7B.")
  }
}

/// The other person, a group for a message to many, or the school when it wrote itself.
private struct Who: View {
  let talk: ListedTalk
  let school: SchoolHere?

  @ScaledMetric(relativeTo: .body) private var size = 40.0

  var body: some View {
    if let initials = talk.initials {
      Face(initials: initials, size: 40)
    } else if talk.audience != nil {
      Image(systemName: "person.2")
        .foregroundStyle(Color(.foreground))
        .frame(width: size, height: size)
        .background(.muted, in: .circle)
        .accessibilityHidden(true)
    } else if let school {
      SchoolCrest(school, size: 40)
    }
  }
}
