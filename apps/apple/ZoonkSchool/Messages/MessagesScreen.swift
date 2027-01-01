import SwiftUI
import ZoonkSchoolsAPI

/// Everyone this person is writing with, the last one first. A dot is something they haven't read.
struct MessagesScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let person: SchoolPerson

  var body: some View {
    let store = dependencies.talks

    Group {
      switch store.talks.state {
      case .loaded(let talks):
        let isSeveral = Set(talks.map(\.schoolId)).count > 1
        let teacherIDs = teacherIDs

        PlacePage(.messages, action: { StartWriting() }) {
          Section {
            ForEach(talks, id: \.id) { talk in
              TalkLink(
                talk: talk, about: talk.children,
                isTeacher: talk.withId.map(teacherIDs.contains) == true,
                school: person.schools.first { $0.id == talk.schoolId }, saysSchool: isSeveral)
            }
          }
        }
      case .empty:
        PlacePage(.messages, action: { StartWriting() }) {
          Section {
            SchoolShelf {
              SchoolCover(
                .kind(.message), title: String(localized: "No messages yet", table: "Messages"),
                ground: .calm)
            }
            .listBlock()
          }
        }
      case .failed: PageNotRead(store.talks).barTitleAfterHero(title)
      case .idle, .loading: PageLoading().barTitleAfterHero(title)
      }
    }
    .loads([store.talks] + familyReads)
  }

  private var childIDs: [String] {
    person.hasFamily || person.kind == .family
      ? dependencies.today.family.value?.children.map(\.id) ?? [] : []
  }

  /// Their children, and whoever teaches each, to say so beside their name.
  private var familyReads: [any CachedResource] {
    guard person.hasFamily || person.kind == .family else { return [] }
    return [dependencies.today.family] + childIDs.map(dependencies.family.teachers)
  }

  private var teacherIDs: Set<String> {
    Set(childIDs.flatMap { dependencies.family.teachers($0).value?.map(\.id) ?? [] })
  }

  private var title: String { String(localized: SchoolPlace.messages.title) }
}

/// One talk, and the way into it.
struct TalkLink: View {
  @Environment(SchoolRouter.self) private var router

  let talk: ListedTalk
  /// After who it's with. Empty on a page about that child.
  let about: [String]
  /// What they teach that child, on their page.
  var subject: String?
  /// They teach the child of whoever reads it.
  var isTeacher = false
  let school: SchoolHere?
  /// Whose school it is, where the list has several.
  var saysSchool = false

  var body: some View {
    Button {
      if talk.audience == nil {
        router.open(TalkPage(deliveryID: talk.id))
      } else {
        router.open(SentMessagePage(deliveryID: talk.id))
      }
    } label: {
      TalkRow(
        talk: talk, about: about, subject: subject, isTeacher: isTeacher, school: school,
        saysSchool: saysSchool
      )
      .disclosureChevron()
    }
    .tint(.primary)
  }
}

/// With whom, about what, and the last thing said in it.
private struct TalkRow: View {
  @Environment(\.stacksContent) private var isStacked

  let talk: ListedTalk
  let about: [String]
  let subject: String?
  let isTeacher: Bool
  let school: SchoolHere?
  let saysSchool: Bool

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

      LastWhen(talk: talk, timeZone: school?.timeZone ?? "UTC")
    }
  }

  private var title: Text {
    if let audience = talk.audience { return Text(verbatim: self.audience(audience.value1)) }
    guard let name = talk.name else { return Text(verbatim: school?.name ?? "") }
    let relation = talk.relation ?? (isTeacher ? "teacher" : nil)
    return Text(
      verbatim: [talkName(name, relation: relation, of: about.first), subject]
        .compactMap(\.self).joinedFacts())
  }

  /// "All of 7B", "15 families in 7B", or everyone.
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
        localized: "\(audience.count) families in \(className)", table: "Messages",
        comment: "A message went to the families of some students of one class, such as 7B.")
  }
}

/// Who somebody is to a child comes before what they wrote: "Jill Moss, Ava’s mother". `relation` is
/// `teacher` for the child's own, and nil for anybody else who works at the school.
func talkName(_ name: String, relation: String?, of child: String?) -> String {
  guard let child else { return name }

  return switch relation {
  case "aunt":
    String(localized: "\(name), \(child)’s aunt", table: "Messages", comment: whoTheyAre)
  case "father":
    String(localized: "\(name), \(child)’s father", table: "Messages", comment: whoTheyAre)
  case "grandfather":
    String(localized: "\(name), \(child)’s grandfather", table: "Messages", comment: whoTheyAre)
  case "grandmother":
    String(localized: "\(name), \(child)’s grandmother", table: "Messages", comment: whoTheyAre)
  case "guardian":
    String(localized: "\(name), \(child)’s guardian", table: "Messages", comment: whoTheyAre)
  case "mother":
    String(localized: "\(name), \(child)’s mother", table: "Messages", comment: whoTheyAre)
  case "teacher":
    String(localized: "\(name), \(child)’s teacher", table: "Messages", comment: whoTheyAre)
  case "uncle":
    String(localized: "\(name), \(child)’s uncle", table: "Messages", comment: whoTheyAre)
  default:
    String(
      localized: "\(name), about \(child)", table: "Messages",
      comment:
        "Who somebody is, or who a conversation is with: somebody at the school who isn't their teacher, and the student it's about."
    )
  }
}

private let whoTheyAre: StaticString =
  "Who somebody is, or who a conversation is with: an adult, and who they are to a student."

extension ListedTalk {
  /// "Jill Moss, Ava’s mother".
  var who: String { talkName(name ?? "", relation: relation, of: children.first) }
}

/// The other person, a class for a message to many, or the school when it wrote itself.
private struct Who: View {
  let talk: ListedTalk
  let school: SchoolHere?

  var body: some View {
    if let name = talk.name, let id = talk.withId {
      PersonFace(person: FacePerson(id: id, name: name), size: 48)
    } else if let className = talk.audience?.value1.className {
      ClassCircle(name: className, isNamed: true, size: 48)
    } else if let school {
      SchoolCrest(school, size: 48)
    }
  }
}
