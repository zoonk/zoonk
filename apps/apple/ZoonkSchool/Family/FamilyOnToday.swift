import SwiftUI
import ZoonkSchoolsAPI

/// One thing a school asks, answered where it's read.
struct QuestionCard: View {
  /// More than this and the answers read better on the message's own page.
  private static let mostHere = 3

  @Environment(SchoolRouter.self) private var router
  @Environment(\.stacksContent) private var isStacked

  let question: FamilyQuestion
  @State private var flow: AnswerFlow

  init(question: FamilyQuestion, messages: FamilyMessages) {
    self.question = question
    _flow = State(initialValue: AnswerFlow(messages.answering(question.deliveryId)))
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 20) {
      VStack(alignment: .leading, spacing: 6) {
        Text(verbatim: question.title)
          .typeStyle(.section)
          .fixedSize(horizontal: false, vertical: true)
          .accessibilityAddTraits(.isHeader)
          .writtenIn(question.language)

        if !question.words.isEmpty {
          Text(verbatim: question.words)
            .typeStyle(.reading)
            // Larger text would cut the very words the answers are about.
            .lineLimit(isStacked ? nil : 4)
            .writtenIn(question.language)
        }
      }

      if (1...Self.mostHere).contains(question.choices.count) {
        AnswerButtons(
          choices: question.choices, chosen: nil, language: question.language, flow: flow,
          size: .extraLarge
        ) {
          // What the school does now is on the message's own page.
          if $0 == .looking { open() }
        }
      } else {
        Button(action: open) {
          Text(
            "Answer the school", tableName: "Family",
            comment: "[button] Opens what the school asked a family.")
        }
        .buttonStyle(.mainAction)
        .controlSize(.large)
      }

      if let problem = flow.problem { FailureLine(message: problem.words) }
    }
    .padding(20)
    .panel()
    .onVisitEnd { flow.leave() }
  }

  private func open() {
    router.open(TalkPage(deliveryID: question.deliveryId))
  }
}

/// Every teacher who wants to talk, one after the other on one trip, booked with one tap.
struct MeetingsTogetherCard: View {
  let meetings: [MeetingTogether]
  let messages: FamilyMessages

  @State private var booking = OneChange()

  var body: some View {
    if let first = meetings.first {
      VStack(alignment: .leading, spacing: 16) {
        let day = SchoolDay.day(first.startsAt, in: first.timeZone, inFull: true)

        Text("Meetings on \(day)", tableName: "Family")
          .typeStyle(.section)
          .fixedSize(horizontal: false, vertical: true)
          .accessibilityAddTraits(.isHeader)

        VStack(spacing: 0) {
          ForEach(meetings, id: \.deliveryId) { meeting in
            if meeting.deliveryId != first.deliveryId { Divider() }

            ListRow(meeting.teacher, description: Text(verbatim: meeting.child)) {
              EmptyView()
            } trailing: {
              Text(verbatim: SchoolDay.time(meeting.startsAt, in: meeting.timeZone))
            }
            .padding(.vertical, rowPadding)
          }
        }

        if let problem = booking.problem {
          FailureLine(
            message: problem.reason == "taken"
              ? LocalizedStringResource(
                "Someone just took one of those times. Look again.", table: "Family")
              : AnswerProblem.notSent.words)
        }

        BusyButton(isBusy: booking.running != nil) {
          booking.run("book", meetings) { await messages.bookTogether(meetings, key: $0) }
        } label: {
          Text(
            "Book them all", tableName: "Family",
            comment: "[button] Takes every suggested time for a family's meetings.")
        }
        .buttonStyle(.mainAction)
        .controlSize(.large)
      }
      .padding(20)
      .panel()
      .onVisitEnd { booking.leave() }
    }
  }
}
