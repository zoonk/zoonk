import SwiftUI
import ZoonkSchoolsAPI

/// One message as its person reads it, answers it and hears it, in their own language, which may be
/// one the app doesn't speak. The same inside its talk and where its link opens it.
struct QuestionView: View {
  let message: SeenMessage
  let messages: FamilyMessages
  let flow: AnswerFlow
  /// The page is already headed by whoever sent it, over what the two of them said with its days.
  var isUnderName = false
  /// Opens what else they asked and nobody answered yet, once this is.
  var next: (() -> Void)?
  /// The page about one child, past a code for whoever came by the link.
  let openReport: (_ childID: String) -> Void

  @State private var way: FileWay?

  private var kind: String { message.kind.rawValue }
  private var isAlarm: Bool { message.state == .alarm }
  private var isOver: Bool {
    !message.mayAnswer || (message.kind == .absence && message.state == .closed)
  }
  private var ground: PanelGround {
    if isAlarm { return .alarm }
    return message.kind == .absence && message.answer == nil && !isOver ? .needed : .asks
  }

  var body: some View {
    let asked = AskedMessage.split(
      kind: kind, title: message.title, words: message.kind == .report ? "" : message.words)

    VStack(alignment: .leading, spacing: 24) {
      QuestionPanel(
        asker: isUnderName ? nil : asker, ground: ground, question: asked.question,
        more: asked.more,
        language: asked.question == message.title ? message.language : message.writtenIn,
        writtenIn: message.writtenIn,
        heard: message.lines.map(\.words) + (isOver ? [] : message.choices.map(\.label)),
        recording: { [messages, message] in await messages.voice(message.id) }
      ) {
        ForEach(message.lines, id: \.subjectKey) { line in
          SubjectWords(
            words: line.words, language: message.writtenIn, subject: line.subject,
            subjectKey: line.subjectKey)
        }

        if AskedMessage.opensTheirPage(kind), let childID = message.reportOf {
          Button {
            openReport(childID)
          } label: {
            Text(verbatim: message.ours.open).wordedIn(message.language)
          }
          .buttonStyle(.mainAction)
          .controlSize(.large)
        }

        // A time they took is what says so for a meeting.
        if message.kind != .meeting, message.answer != nil || isAlarm {
          AfterAnswerLine(message: message, isAlarm: isAlarm)
        }
        if message.kind != .meeting, message.answer != nil { NextQuestion(open: next) }

        if !isOver { ways }

        if let problem = flow.problem, !problem.isOfFile { FailureLine(message: problem.words) }
      }

      if !isOver, AskedMessage.takesWords(kind) { SayMore(message: message, flow: flow) }

      AccessibilityStack(alignment: .firstTextBaseline, spacing: 16) {
        if !isUnderName {
          Text(verbatim: SchoolDay.moment(message.sentAt, in: message.timeZone))
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        OriginalWords(message: message)
      }
    }
    .picksFiles($way, add: flow.send)
  }

  private var asker: PanelAsker {
    .init(
      words: message.sender ?? message.school.name,
      face: message.sender.flatMap { name in
        message.senderId.map { FacePerson(id: $0, name: name) }
      },
      crest: SchoolCrest(
        name: message.school.name, color: message.school.color,
        url: message.school.crestUrl.flatMap { URL(string: $0) }))
  }

  @ViewBuilder private var ways: some View {
    VStack(alignment: .leading, spacing: 12) {
      if !message.choices.isEmpty {
        AnswerButtons(
          choices: message.choices, chosen: message.answer?.choice, language: message.writtenIn,
          flow: flow)
      }

      if let sendPaper = message.ours.sendPaper {
        SendPapers(message: message, label: sendPaper, flow: flow, way: $way)
      }

      if message.kind == .meeting {
        MeetingTimes(times: messages.times(message.id), flow: flow, next: next)
      }
    }
    .frame(maxWidth: 576, alignment: .leading)
  }
}

/// What else the same person asked, which on a phone is further down than anybody looks.
struct NextQuestion: View {
  let open: (() -> Void)?

  var body: some View {
    if let open {
      Button(action: open) {
        Text(
          "Next question", tableName: "Family",
          comment:
            "[from-school] On a button, under a question a family just answered: opens the other one they were asked."
        )
      }
      .buttonStyle(.mainAction)
      .controlSize(.large)
    }
  }
}

extension AnswerProblem {
  var words: LocalizedStringResource {
    switch self {
    case .fileNotSent:
      LocalizedStringResource("That file didn’t get through. Try again.", table: "Family")
    case .fileTooBig:
      LocalizedStringResource(
        "That file is too big. The most is \(PickedFile.mostMegabytes) MB.", table: "Family")
    case .fileUnreadable:
      LocalizedStringResource(
        "We couldn’t read that file. Try again, or try a PDF.", table: "Family")
    case .notSent:
      LocalizedStringResource("That didn’t get through. Try again.", table: "Family")
    case .timeTaken:
      LocalizedStringResource("Someone just took that time. Pick another.", table: "Family")
    }
  }
}

/// The words as they were written, one tap from their translation.
private struct OriginalWords: View {
  let message: SeenMessage

  @State private var isShown = false

  var body: some View {
    if let original = message.original {
      VStack(alignment: .leading, spacing: 12) {
        let name = Locale.appLanguage.languageTitle(original.language)

        Button {
          isShown.toggle()
        } label: {
          Label {
            Text(verbatim: name)
          } icon: {
            TranslateMark()
          }
        }
        .buttonStyle(.ghost.onEdge(.leading))
        .controlSize(.large)
        .accessibilityLabel(Text("As it was written", tableName: "Family"))
        .accessibilityValue(Text(verbatim: name))
        .accessibilityAddTraits(isShown ? .isSelected : [])

        if isShown {
          Text(verbatim: original.words)
            .typeStyle(.reading)
            .fixedSize(horizontal: false, vertical: true)
            .textSelection(.enabled)
            .writtenIn(original.language)
            .padding(16)
            .well()
        }
      }
    } else if message.writtenIn != message.language {
      // Nobody could translate it, so what's shown is already the sender's.
      Label {
        Text(verbatim: Locale.appLanguage.languageTitle(message.writtenIn))
      } icon: {
        TranslateMark()
      }
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
    }
  }
}

/// The system's is two bubbles wide, so it shrinks to one mark's room.
struct TranslateMark: View {
  @ScaledMetric(relativeTo: .subheadline) private var side = 18.0

  var body: some View {
    Image(systemName: "translate")
      .resizable()
      .scaledToFit()
      .frame(width: side, height: side)
      .accessibilityHidden(true)
  }
}

/// What the school does with their answer: it knows, it's looking for their child, or somebody has
/// to read it first.
private struct AfterAnswerLine: View {
  let message: SeenMessage
  let isAlarm: Bool

  @ScaledMetric(relativeTo: .title3) private var mark = 24.0

  /// Words alone may say that nobody knows where the child is, so nothing here says the school does.
  private var isToRead: Bool { message.state == .toRead }

  private var detail: String? {
    isAlarm ? message.calledBy : isToRead ? message.answer?.words : nil
  }

  var body: some View {
    HStack(spacing: 16) {
      Image(systemName: isAlarm ? "phone.arrow.down.left" : "checkmark")
        .resizable()
        .scaledToFit()
        .fontWeight(.semibold)
        .foregroundStyle(isAlarm ? Color(.foreground) : .success)
        .frame(width: mark, height: mark)
        .accessibilityHidden(true)

      VStack(alignment: .leading, spacing: 2) {
        Text(verbatim: ours).typeStyle(.stepHeading).writtenIn(message.language)

        if let detail {
          Text(verbatim: detail).typeStyle(.reading)
        }

        if let papers = message.answer?.papers.count, papers > 0 {
          HStack(spacing: 6) {
            Image(systemName: "paperclip").accessibilityHidden(true)
            Text(papers, format: .number)
          }
          .typeStyle(.reading)
          .foregroundStyle(.mutedForeground)
        }
      }
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .wordedIn(message.language)
    .accessibilityElement(children: .combine)
    .announcesStatus(isAlarm || !isToRead ? ours : nil)
  }

  private var ours: String {
    guard isAlarm else { return isToRead ? message.ours.sent : message.ours.thanks }
    return message.calledBy == nil ? message.ours.waitForCall : message.ours.calling
  }
}

/// What a teacher wrote, over its subject's own mark.
struct SubjectWords: View {
  let words: String
  let language: String
  let subject: String
  let subjectKey: String

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      TeachersWords(words: words, language: language)
      SubjectName(name: subject, subjectKey: subjectKey)
    }
  }
}

struct TeachersWords: View {
  let words: String
  let language: String

  var body: some View {
    Text(verbatim: words)
      .typeStyle(.stepHeading.weight(.medium))
      .fixedSize(horizontal: false, vertical: true)
      .writtenIn(language)
  }
}

struct SubjectName: View {
  let name: String
  let subjectKey: String

  var body: some View {
    HStack(spacing: 8) {
      SubjectGlyph(subject: SchoolSubject.color(of: subjectKey))
      Text(verbatim: name)
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
    }
  }
}
