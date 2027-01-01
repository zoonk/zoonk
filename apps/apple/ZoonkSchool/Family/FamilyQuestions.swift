import SwiftUI
import ZoonkSchoolsAPI

/// What a family answered on this visit, kept over the list its rows come and go in. A question that
/// was answered stays where it was, to be changed, though the school asks it no more.
@MainActor
@Observable
final class FamilyAnswers {
  private(set) var questions: [FamilyQuestion] = []
  /// By the message, what they pressed.
  fileprivate var said: [String: String] = [:]
  fileprivate var index = 0
  fileprivate let booking = OneChange()
  @ObservationIgnored private var flows: [String: AnswerFlow] = [:]

  func take(_ asked: [FamilyQuestion]) {
    let now = Dictionary(asked.map { ($0.deliveryId, $0) }) { first, _ in first }
    let kept = questions.compactMap {
      now[$0.deliveryId] ?? (said[$0.deliveryId] == nil ? nil : $0)
    }
    let known = Set(kept.map(\.deliveryId))
    questions = kept + asked.filter { !known.contains($0.deliveryId) }
  }

  fileprivate func flow(_ question: FamilyQuestion, _ messages: FamilyMessages) -> AnswerFlow {
    if let flow = flows[question.deliveryId] { return flow }
    let flow = AnswerFlow(messages.answering(question.deliveryId))
    flows[question.deliveryId] = flow
    return flow
  }

  func leave() {
    booking.leave()
    for flow in flows.values { flow.leave() }
    questions = questions.filter { said[$0.deliveryId] == nil }
    said = [:]
    index = 0
  }
}

extension View {
  /// The page keeps `answers` and ends them with its visit.
  func asksFamily(_ answers: FamilyAnswers, _ family: Resource<FamilyToday>) -> some View {
    onChange(of: family.value?.asked, initial: true) { _, asked in answers.take(asked ?? []) }
      .onVisitEnd { answers.leave() }
  }
}

/// What waits for this family's answer, one at a time, the one about a child who isn't there first.
/// "1 of 2 ›" goes on without answering.
struct FamilyQuestions: View {
  let day: FamilyToday
  let schools: [SchoolHere]
  let answers: FamilyAnswers

  @Environment(SchoolDependencies.self) private var dependencies

  var body: some View {
    let together = day.together
    let count = answers.questions.count + together.count
    let index = min(answers.index, count - 1)

    Group {
      if answers.questions.indices.contains(index) {
        Question(
          question: answers.questions[index], schools: schools, answers: answers,
          messages: dependencies.familyMessages, pager: pager(index, count)
        )
        .id(answers.questions[index].deliveryId)
      } else if together.indices.contains(index - answers.questions.count) {
        let meetings = together[index - answers.questions.count]
        MeetTogether(
          meetings: meetings,
          school: schools.first { $0.id == meetings.first?.schoolId },
          booking: answers.booking, messages: dependencies.familyMessages,
          pager: pager(index, count))
      }
    }
  }

  private func pager(_ index: Int, _ count: Int) -> Pager {
    Pager(current: index + 1, of: count) { answers.index = (index + 1) % count }
  }
}

private struct Question: View {
  /// More than this and the answers read better on the message's own page.
  private static let mostHere = 3
  /// Nobody agrees to words they haven't seen: a longer message is answered on its own page.
  private static let mostWordsHere = 240

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let question: FamilyQuestion
  let schools: [SchoolHere]
  let answers: FamilyAnswers
  let messages: FamilyMessages
  let pager: Pager

  private var school: SchoolHere? { schools.first { $0.id == question.schoolId } }
  private var isAnsweredHere: Bool {
    (1...Self.mostHere).contains(question.choices.count)
      && question.words.count <= Self.mostWordsHere
  }

  var body: some View {
    let asked = AskedMessage.split(
      kind: question.kind, title: question.title, words: question.words)
    let flow = answers.flow(question, messages)
    let said = question.choices.first { $0.key == answers.said[question.deliveryId] }
    let from = question.from

    QuestionPanel(
      asker: .init(
        words: asker, face: from.map { FacePerson(id: $0.id, initials: $0.initials) },
        crest: school.map { SchoolCrest($0) }),
      ground: question.kind == "absence" ? .needed : .asks, question: asked.question,
      more: asked.more, language: question.language, writtenIn: question.language,
      heard: isAnsweredHere ? question.choices.map(\.label) : []
    ) {
      VStack(alignment: .leading, spacing: 16) {
        if let said {
          answered(said)
        } else if isAnsweredHere {
          AnswerButtons(
            choices: question.choices, chosen: nil, language: question.language, flow: flow
          ) { choice, next in
            // What the school does now is on the message's own page.
            if next == .looking { open() } else { answers.said[question.deliveryId] = choice }
          }
        } else {
          Button(action: open) { Text(verbatim: question.answer).wordedIn(question.language) }
            .buttonStyle(.outline)
            .onCover()
            .controlSize(.extraLarge)
            .buttonSizing(.flexible)
        }

        if let problem = flow.problem { FailureLine(message: problem.words) }

        HStack(spacing: 16) {
          if let from {
            Button(action: open) {
              Text(
                "Write to \(from.name.split(separator: " ").first.map(String.init) ?? from.name)",
                tableName: "Family",
                comment:
                  "Under a question from a teacher: opens the message, to write back instead of picking an answer."
              )
            }
            .buttonStyle(.ghost.onEdge(.leading))
          }
          Spacer(minLength: 0)
          pager
        }
      }
      .frame(maxWidth: 576, alignment: .leading)
    }
  }

  private func answered(_ said: AnswerChoice) -> some View {
    let words = String(
      localized: "You said: \(said.label)", table: "Family",
      comment: "After a parent answered a school's question. %@ is what they pressed, such as Yes.")

    return HStack(spacing: 12) {
      DoneMark().typeStyle(.section)
      Text(verbatim: words)
        .typeStyle(.section)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
      Button {
        answers.said[question.deliveryId] = nil
      } label: {
        Text("Change", tableName: "Family", comment: "Answers a school's question again.")
      }
      .buttonStyle(.ghost.onEdge(.trailing))
    }
    .frame(minHeight: 64)
    .announcesStatus(words)
  }

  /// "Grace Lin, Ava's teacher", from the family's side.
  private var asker: String {
    guard let from = question.from else { return school?.name ?? "" }
    guard question.children.count == 1, let child = question.children.first else {
      return from.name
    }

    let teaches =
      dependencies.family.teachers(child.id).value?.contains { $0.id == from.id } == true
    return teaches
      ? String(
        localized: "\(from.name), \(child.name)’s teacher", table: "Family",
        comment:
          "Who asks a family something: the first is the teacher and the second what the family calls their child."
      )
      : String(
        localized: "\(from.name), about \(child.name)", table: "Family",
        comment:
          "Who asks a family something: the first works at the school, and it's about the second, their child."
      )
  }

  private func open() {
    router.open(TalkPage(deliveryID: question.deliveryId))
  }
}

/// Every teacher who wants to talk, one after the other on one trip, booked with one press.
private struct MeetTogether: View {
  @Environment(SchoolRouter.self) private var router

  /// In the order they happen.
  let meetings: [MeetingTogether]
  let school: SchoolHere?
  let booking: OneChange
  let messages: FamilyMessages
  let pager: Pager

  var body: some View {
    if let first = meetings.first {
      let day = SchoolDay.day(first.startsAt, in: first.timeZone, inFull: true)
      let times = meetings.map { meeting in
        (
          id: meeting.deliveryId, time: SchoolDay.time(meeting.startsAt, in: meeting.timeZone),
          who: String(
            localized: "\(meeting.teacher), about \(meeting.child)", table: "Family",
            comment:
              "Who asks a family something: the first works at the school, and it's about the second, their child."
          ), place: MeetingPlace(how: meeting.how.rawValue, place: meeting.place)
        )
      }

      QuestionPanel(
        asker: .init(words: school?.name ?? "", crest: school.map { SchoolCrest($0) }),
        question: String(
          localized: "Meet \(meetings.count) teachers on \(day)?", table: "Family",
          comment: "Asks a parent to take one time with each teacher, on one day."),
        language: Locale.appLanguage.identifier, writtenIn: Locale.appLanguage.identifier,
        heard: times.map { "\($0.time), \($0.who)" }
      ) {
        VStack(alignment: .leading, spacing: 20) {
          FaceStack(
            people: meetings.map { FacePerson(id: $0.deliveryId, name: $0.teacher) }, size: 40)

          VStack(alignment: .leading, spacing: 12) {
            ForEach(times, id: \.id) { one in
              AccessibilityStack(alignment: .firstTextBaseline, spacing: 20) {
                Text(verbatim: one.time)
                  .typeStyle(.stepHeading.monospacedDigit())
                  .frame(minWidth: 80, alignment: .leading)
                VStack(alignment: .leading, spacing: 2) {
                  Text(verbatim: one.who).typeStyle(.stepHeading.weight(.regular))
                  MeetingPlaceLine(place: one.place).typeStyle(.body)
                }
              }
              .fixedSize(horizontal: false, vertical: true)
              .accessibilityElement(children: .combine)
            }
          }

          if let problem = booking.problem {
            FailureLine(
              message: problem.reason == "taken"
                ? LocalizedStringResource(
                  "Someone just took one of those times. Look again.", table: "Family")
                : AnswerProblem.notSent.words)
          }

          VStack(spacing: 12) {
            BusyButton(isBusy: booking.running != nil) {
              booking.run("book", meetings) { await messages.bookTogether(meetings, key: $0) }
            } label: {
              Text(
                "Book them all", tableName: "Family",
                comment: "[button] Takes every suggested time for a family's meetings.")
            }
            .buttonStyle(.outline)
            .onCover()
            Button {
              router.open(TalkPage(deliveryID: first.deliveryId))
            } label: {
              Text(
                "Choose other times", tableName: "Family",
                comment:
                  "[button] In place of the times suggested for several meetings: opens the first one, to pick another."
              )
            }
            .buttonStyle(.outline)
            .onCover()
          }
          .controlSize(.extraLarge)
          .buttonSizing(.flexible)

          pager.frame(maxWidth: .infinity, alignment: .trailing)
        }
        .frame(maxWidth: 576, alignment: .leading)
      }
    }
  }
}
