import SwiftUI

extension ActivityRenderer {
  static let sourceComparison = ActivityRenderer(
    template: "sourceComparison",
    grade: ActivityExpectedAnswer.grader(SourceComparisonFields.self) { $0.expected }
  ) { context, fields in
    SourceComparisonCanvas(fields: fields, context: context)
  }
}

struct SourceComparisonFields: Decodable, Hashable, Sendable {
  struct Citation: Decodable, Hashable, Sendable {
    let title: String
    let publisher: String?
    let url: String?
    let year: Int?
  }

  struct Passage: Decodable, Hashable, Sendable, Identifiable {
    let id: String
    let isTarget: Bool
    let text: String
  }

  struct Source: Decodable, Hashable, Sendable, Identifiable {
    let author: String
    let citation: Citation
    let date: String
    let excerpt: String
    let id: String
    let passages: [Passage]
  }

  enum LegendEntry {
    case whatToMark, missed, wrongMark
  }

  let markPrompt: String
  let sources: [Source]

  var targets: [String] {
    sources.flatMap { $0.passages.filter(\.isTarget).map(\.id) }
  }

  var expected: ActivityExpectedAnswer {
    .selection(targets)
  }

  /// Nil on a checked screen whose answer doesn't hold the learner's marks (a choice check, or one
  /// from an earlier sitting), which shows what to mark instead.
  static func learnerMarks(answer: ActivityAnswer?, phase: ActivityPhase) -> [String]? {
    if let ids = answer?.ids {
      return ids
    }

    if case .checked = phase {
      return nil
    }

    return []
  }

  func legend(marked: [String]) -> [LegendEntry] {
    let passages = sources.flatMap(\.passages)
    let found = passages.contains { $0.isTarget && marked.contains($0.id) }
    let missed = passages.contains { $0.isTarget && !marked.contains($0.id) }
    let wrong = passages.contains { !$0.isTarget && marked.contains($0.id) }

    return [found ? .whatToMark : nil, missed ? .missed : nil, wrong ? .wrongMark : nil]
      .compactMap(\.self)
  }
}

struct ExcerptSegment: Hashable {
  let passageId: String?
  let text: String

  /// Mirrors core's `splitExcerpt`: each passage at its first exact occurrence; a later overlapping
  /// one is skipped.
  static func split(_ excerpt: String, passages: [SourceComparisonFields.Passage])
    -> [ExcerptSegment]
  {
    let located =
      passages
      .compactMap { passage -> (id: String, range: Range<String.Index>)? in
        guard !passage.text.isEmpty, let range = excerpt.range(of: passage.text) else { return nil }
        return (passage.id, range)
      }
      .sorted { $0.range.lowerBound < $1.range.lowerBound }

    var ranges: [(id: String, range: Range<String.Index>)] = []

    for item in located
    where item.range.lowerBound >= (ranges.last?.range.upperBound ?? excerpt.startIndex) {
      ranges.append(item)
    }

    var segments: [ExcerptSegment] = []
    var cursor = excerpt.startIndex

    for item in ranges {
      if cursor < item.range.lowerBound {
        segments.append(
          ExcerptSegment(passageId: nil, text: String(excerpt[cursor..<item.range.lowerBound])))
      }

      segments.append(ExcerptSegment(passageId: item.id, text: String(excerpt[item.range])))
      cursor = item.range.upperBound
    }

    if cursor < excerpt.endIndex {
      segments.append(ExcerptSegment(passageId: nil, text: String(excerpt[cursor...])))
    }

    return segments
  }
}

private struct SourceComparisonCanvas: View {
  private enum PassageState {
    case unmarked, marked, correct, incorrect, missed
  }

  private static let passageScheme = "zoonk-passage"

  let fields: SourceComparisonFields
  let context: ActivityCanvasContext

  @ActivityState private var learnerMarks: [String]?

  init(fields: SourceComparisonFields, context: ActivityCanvasContext) {
    self.fields = fields
    self.context = context
    _learnerMarks = ActivityState(
      wrappedValue: SourceComparisonFields.learnerMarks(
        answer: context.answer, phase: context.phase), "learnerMarks")
  }

  private var marked: [String] {
    learnerMarks ?? fields.targets
  }

  private var isChecked: Bool {
    if case .checked = context.phase { true } else { false }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      LessonRichText(fields.markPrompt)
        .typeStyle(.body.weight(.medium))

      ForEach(Array(fields.sources.enumerated()), id: \.element.id) { index, source in
        sourceCard(source, symbol: index.isMultiple(of: 2) ? "scroll" : "book")
      }

      // Its line is held from the start, so the check's legend moves nothing.
      if context.phase != .explore {
        legend(fields.legend(marked: marked))
          .opacity(isChecked ? 1 : 0)
      }
    }
    .environment(
      \.openURL,
      OpenURLAction { url in
        guard url.scheme == Self.passageScheme else {
          return LinkOpening.open(url)
        }

        toggle(url.lastPathComponent)
        return .handled
      })
  }

  private func legend(_ entries: [SourceComparisonFields.LegendEntry]) -> some View {
    FlowLayout(spacing: 12) {
      ForEach(entries, id: \.self) { entry in
        switch entry {
        case .whatToMark:
          Label {
            Text(
              "What to mark", tableName: "Activities",
              comment: "Legend: the passages the question was about")
          } icon: {
            RoundedRectangle(cornerRadius: 2).fill(Color.success.opacity(0.3)).frame(
              width: 16, height: 10)
          }
        case .missed:
          Label {
            Text(
              "Missed", tableName: "Activities",
              comment: "[unmarked-passage] Legend: a passage the learner should have marked")
          } icon: {
            Rectangle().fill(Color.success).frame(width: 16, height: 2)
          }
        case .wrongMark:
          Label {
            Text(
              "Wrong mark", tableName: "Activities",
              comment: "Legend: a passage the learner marked by mistake")
          } icon: {
            RoundedRectangle(cornerRadius: 2).fill(Color.destructive.opacity(0.3)).frame(
              width: 16, height: 10)
          }
        }
      }
    }
    .typeStyle(.meta)
    .foregroundStyle(.mutedForeground)
    .accessibilityHidden(true)
  }

  private func sourceCard(_ source: SourceComparisonFields.Source, symbol: String) -> some View {
    let citation = [
      source.citation.title, source.citation.publisher, source.citation.year.map(String.init),
    ]
    .compactMap(\.self)
    .joined(separator: ", ")

    return VStack(alignment: .leading, spacing: 10) {
      Label {
        VStack(alignment: .leading, spacing: 0) {
          Text(source.author)
            .typeStyle(.note.weight(.semibold))
          Text(source.date)
            .typeStyle(.meta)
            .foregroundStyle(.mutedForeground)
        }
      } icon: {
        Image(systemName: symbol)
          .foregroundStyle(.vizAccent)
      }
      .accessibilityElement(children: .combine)

      Text(excerpt(source))
        .lineSpacing(6)
        .accessibilityLabel(Text(verbatim: source.excerpt))
        .accessibilityValue(markedValue(source))
        .accessibilityActions {
          if !isChecked {
            ForEach(source.passages) { passage in
              Button {
                toggle(passage.id)
              } label: {
                if marked.contains(passage.id) {
                  Text(
                    "Unmark: \(passage.text)", tableName: "Activities",
                    comment: "VoiceOver action that unmarks a passage of a source")
                } else {
                  Text(
                    "Mark: \(passage.text)", tableName: "Activities",
                    comment: "VoiceOver action that marks a passage of a source")
                }
              }
            }
          }
        }

      if let url = source.citation.url.flatMap(URL.init(string:)) {
        Link(citation, destination: url)
          .typeStyle(.meta)
          .underline()
      } else {
        Text(citation)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding()
    .activityBox()
  }

  private func excerpt(_ source: SourceComparisonFields.Source) -> AttributedString {
    ExcerptSegment.split(source.excerpt, passages: source.passages).reduce(into: AttributedString())
    {
      text, segment in
      var part = AttributedString(segment.text)

      if let id = segment.passageId, let passage = source.passages.first(where: { $0.id == id }) {
        if !isChecked {
          var link = URLComponents()
          link.scheme = Self.passageScheme
          link.path = "/\(id)"
          part.link = link.url
        }

        part.swiftUI.foregroundColor = Color.primary

        switch state(of: passage) {
        case .unmarked:
          part.swiftUI.underlineStyle = Text.LineStyle(pattern: .dot, color: .vizAccent)
        case .marked:
          part.swiftUI.backgroundColor = Color.vizHighlight.opacity(0.25)
        case .correct:
          part.swiftUI.backgroundColor = Color.success.opacity(0.2)
        case .incorrect:
          part.swiftUI.backgroundColor = Color.destructive.opacity(0.2)
        case .missed:
          part.swiftUI.underlineStyle = Text.LineStyle(pattern: .dash, color: .success)
        }
      }

      text += part
    }
  }

  private func state(of passage: SourceComparisonFields.Passage) -> PassageState {
    let isMarked = marked.contains(passage.id)

    guard isChecked else {
      return isMarked ? .marked : .unmarked
    }

    if passage.isTarget {
      return isMarked ? .correct : .missed
    }

    return isMarked ? .incorrect : .unmarked
  }

  private func markedValue(_ source: SourceComparisonFields.Source) -> Text {
    let texts = source.passages.filter { marked.contains($0.id) }.map(\.text)

    if learnerMarks == nil {
      return texts.isEmpty
        ? Text(verbatim: "")
        : Text(
          "What to mark: \(texts.joined(separator: "; ")).", tableName: "Activities",
          comment:
            "VoiceOver: the passages of a source the question was about, shown in place of the learner's marks"
        )
    }

    return texts.isEmpty
      ? Text(
        "Nothing marked yet.", tableName: "Activities",
        comment: "VoiceOver: no passage of a source is marked")
      : Text(
        "You marked: \(texts.joined(separator: "; ")).", tableName: "Activities",
        comment: "VoiceOver: the passages of a source the learner marked")
  }

  private func toggle(_ id: String) {
    guard !isChecked, fields.sources.contains(where: { $0.passages.contains { $0.id == id } })
    else {
      return
    }

    let next = marked.contains(id) ? marked.filter { $0 != id } : marked + [id]
    learnerMarks = next

    if case .interaction = context.check {
      context.setAnswer(next.isEmpty ? nil : .selection(next))
    }
  }
}
