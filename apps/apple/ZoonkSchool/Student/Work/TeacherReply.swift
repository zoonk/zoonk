import SwiftUI
import ZoonkSchoolsAPI

/// What a teacher wrote back, first on the page it's about.
struct TeacherReplyWords: View {
  let words: String
  let from: SchoolSchemas.ReplyTeacher?

  var body: some View {
    HStack(alignment: .top, spacing: 16) {
      if let from {
        PersonFace(person: FacePerson(id: from.id, name: from.name), size: 44)
      } else {
        Image(systemName: "envelope").foregroundStyle(.mutedForeground)
      }
      Text(verbatim: words)
        .typeStyle(.reading)
        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
        .accessibilityLabel(
          Text(verbatim: [from?.name ?? Self.teacher, words].joined(separator: ", ")))
      HeardByYoung(words: words)
    }
    .padding(20)
    .background(
      from == nil ? Color.muted.opacity(0.6) : Color.success.opacity(0.15),
      in: .rect(cornerRadius: Radius.xl, style: .continuous)
    )
    .listBlock()
  }

  private static var teacher: String {
    String(localized: "Your teacher wrote", table: "Study")
  }
}

/// Words a child who doesn't read yet can press to hear. Nothing for anybody else.
struct HeardByYoung: View {
  @Environment(SchoolSessions.self) private var sessions

  let words: String

  var body: some View {
    if sessions.current?.who.isYoung == true {
      ReadAloudButton(language: Locale.appLanguage.identifier, lines: [words])
    }
  }
}

/// A teacher's words about a lesson or practice, over the answers they read.
struct RepliedSections: View {
  let reply: TeachersReply

  var body: some View {
    Section { TeacherReplyWords(words: reply.words, from: reply.from?.value1) }

    if !reply.answers.isEmpty {
      Section {
        ForEach(reply.answers, id: \.id) { answer in
          HStack(alignment: .firstTextBaseline, spacing: MarkColumnMetrics.gap) {
            Image(systemName: answer.isRight ? "checkmark" : "arrow.counterclockwise")
              .foregroundStyle(answer.isRight ? Color(.success) : Color(.warning))
              .accessibilityLabel(
                answer.isRight
                  ? Text(
                    "Right", tableName: "Study",
                    comment: "[answer-status] A question answered right.")
                  : Text(
                    "To see again", tableName: "Study",
                    comment:
                      "An answer a student got wrong, said as something to look at once more."
                  ))

            VStack(alignment: .leading, spacing: 2) {
              Text(verbatim: answer.question)
                .typeStyle(.note)
                .foregroundStyle(.mutedForeground)
              Text(verbatim: answer.text)
                .typeStyle(.body)
            }
          }
          .accessibilityElement(children: .combine)
        }
      }
    }
  }
}

/// What was given to read, open until they start writing: then their own text is what they come for.
struct TextsFirst: View {
  let texts: [SchoolSchemas.TextToReadFirst]
  @State private var isOpen: Bool

  init(texts: [SchoolSchemas.TextToReadFirst], startsOpen: Bool) {
    self.texts = texts
    _isOpen = State(initialValue: startsOpen)
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      QuietFoldButton(
        label: Text(
          "Read first", tableName: "Study", comment: "Texts a student reads before they write."),
        isOpen: $isOpen)

      if isOpen {
        ForEach(texts, id: \.title) { text in
          VStack(alignment: .leading, spacing: 8) {
            Text(verbatim: text.title)
              .typeStyle(.rowTitle)
              .accessibilityAddTraits(.isHeader)
            Text(verbatim: text.text)
              .typeStyle(.reading)
            if let author = text.author {
              Text(verbatim: author)
                .typeStyle(.note)
                .foregroundStyle(.mutedForeground)
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(16)
          .panel()
        }
      }
    }
    .listBlock()
  }
}

/// What the teacher reads a text for, one press away while they write.
struct ReadFor: View {
  let points: [WorkToHandIn.ReadForPayloadPayload]

  var body: some View {
    QuietDisclosure(
      label: Text(
        "What your teacher looks for", tableName: "Study",
        comment: "Opens, for a student writing a text, what their teacher will look at in it.")
    ) {
      VStack(alignment: .leading, spacing: 12) {
        ForEach(points, id: \.id) { point in
          VStack(alignment: .leading, spacing: 2) {
            Text(verbatim: point.criterion)
              .typeStyle(.note.weight(.medium))
            Text(verbatim: point.description)
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
          }
          .accessibilityElement(children: .combine)
        }
      }
      .padding(.top, 12)
    }
    .listBlock()
  }
}

extension TypeStyle {
  /// A text whose marked words are pressed: its lines a thumb's reach apart, as the web's `leading-9`.
  fileprivate static let markedPassage = TypeStyle(
    size: 18, relativeTo: .body, weight: .regular, lineHeight: 2)
}

/// What a teacher made of a text, for the student who wrote it: how much of each point is there, and
/// then their own words, marked. Blue does what was asked, amber is where to look again, and pressing
/// one opens its point, so color never says it alone.
struct TextReply: View {
  private static let topLevel = 4

  let reply: WorkToHandIn.ReplyPayload
  /// What was asked, over what they wrote. Empty where the page says it itself.
  let prompt: String
  /// They're changing the same text in the box under this, so here it's only for the passages marked
  /// in it.
  var isInBox = false
  @State private var openID: String?

  private var showsText: Bool { !isInBox || reply.points.contains { $0.span != nil } }

  var body: some View {
    Section {
      ForEach(reply.points, id: \.id) { point in
        if point.span == nil {
          row(point)
        } else {
          Button {
            press(point.id)
          } label: {
            row(point).contentShape(.rect)
          }
          .tint(.primary)
          .accessibilityAddTraits(openID == point.id ? .isSelected : [])
        }
      }
    }

    if showsText || !prompt.isEmpty {
      Section {
        VStack(alignment: .leading, spacing: 12) {
          if !prompt.isEmpty {
            Text(verbatim: prompt)
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
              .fixedSize(horizontal: false, vertical: true)
          }
          if showsText {
            Text(markedText)
              .typeStyle(.markedPassage)
              .environment(
                \.openURL,
                OpenURLAction { url in
                  press(url.lastPathComponent)
                  return .handled
                })
          }
        }
        .listBlock()
      }
    }
  }

  private func press(_ id: String) {
    openID = openID == id ? nil : id
  }

  private func row(_ point: WorkToHandIn.ReplyPayload.PointsPayloadPayload) -> some View {
    VStack(alignment: .leading, spacing: 4) {
      HStack(spacing: 16) {
        Text(verbatim: point.criterion)
          .typeStyle(.rowTitle)
          .frame(maxWidth: .infinity, alignment: .leading)
        if let level = point.level { bars(level) }
      }
      if !point.reason.isEmpty {
        Text(verbatim: point.reason)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
    }
    .multilineTextAlignment(.leading)
    .currentRow(openID == point.id, keepsSeparators: true)
  }

  /// How much of a point is there, as bars and never as a number: a mark is another page's.
  private func bars(_ level: Int) -> some View {
    HStack(spacing: 4) {
      ForEach(1...Self.topLevel, id: \.self) { step in
        RoundedRectangle(cornerRadius: 2)
          .fill(step <= level ? Color(.foreground) : .surface3)
          .frame(width: 24, height: 8)
      }
    }
    .accessibilityElement()
    .accessibilityLabel(
      Text(
        "\(level) of \(Self.topLevel)", tableName: "Study",
        comment: "For VoiceOver: how much of a point is there, drawn as bars."))
  }

  private var markedText: AttributedString {
    let marks = reply.points.compactMap { point in
      point.span.map {
        TextMark(
          id: point.id, level: point.level,
          span: $0.value1.start..<max($0.value1.start, $0.value1.end))
      }
    }

    return TextPiece.cut(reply.text, marks: marks, openID: openID).reduce(into: .init()) {
      text, piece in
      var words = AttributedString(piece.text)

      if let mark = piece.mark {
        let isOpen = mark.id == openID
        let color: Color =
          switch mark.works {
          case true?: Color(.success)
          case false?: Color(.warning)
          case nil: .mutedForeground
          }
        words.link = URL(string: "point:/")?.appending(path: mark.id)
        words.foregroundColor = Color(.foreground)
        words.backgroundColor = color.opacity(isOpen ? 0.4 : 0.2)
        if isOpen { words.underlineStyle = .single }
      }

      text += words
    }
  }
}
