import SwiftUI
import ZoonkSchoolsAPI

/// Everyone this person is writing with, the last one first. A dot is something they haven't read.
struct MessagesScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(SchoolSessions.self) private var sessions

  let person: SchoolPerson

  var body: some View {
    let store = dependencies.talks

    Group {
      switch store.talks.state {
      case .loaded(let talks):
        let isSeveral = Set(talks.map(\.schoolId)).count > 1

        PlacePage(.messages) {
          if sessions.here.school?.writesToFamilies == true {
            Section { StartWriting().listBlock() }
          }

          Section {
            ForEach(talks, id: \.id) { talk in
              Button {
                if talk.audience == nil {
                  router.open(TalkPage(deliveryID: talk.id))
                } else {
                  router.open(SentMessagePage(deliveryID: talk.id))
                }
              } label: {
                TalkRow(
                  talk: talk, school: person.schools.first { $0.id == talk.schoolId },
                  isSeveral: isSeveral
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
      case .failed: PageDidNotLoad(resource: store.talks).barTitleAfterHero(title)
      case .idle, .loading: PageLoading().barTitleAfterHero(title)
      }
    }
    .loads(store.talks)
  }

  private var title: String { String(localized: SchoolPlace.messages.title) }
}

private struct TalkRow: View {
  let talk: ListedTalk
  let school: SchoolHere?
  let isSeveral: Bool

  var body: some View {
    HStack(spacing: 12) {
      Who(talk: talk, school: school)

      VStack(alignment: .leading, spacing: 2) {
        title
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))
          .lineLimit(2)

        Text(verbatim: talk.words)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
          .lineLimit(1)
          .writtenIn(talk.language)

        if isSeveral, talk.name != nil, let school {
          SchoolCrest(school, size: 18, isNamed: true)
        }
      }
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)

      if talk.isNew {
        Circle()
          .fill(Color(.foreground))
          .frame(width: 10, height: 10)
          .accessibilityLabel(
            Text("New", tableName: "Messages", comment: "A message nobody read yet."))
      }
    }
  }

  private var title: Text {
    let name = talk.audience.map { audience($0.value1) } ?? talk.name ?? school?.name ?? ""
    let children = talk.children.formatted(.list(type: .and).locale(.appLanguage))
    var words = AttributedString(name)

    if !talk.children.isEmpty {
      var about = AttributedString(" · \(children)")
      about.foregroundColor = Color.mutedForeground
      words += about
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
