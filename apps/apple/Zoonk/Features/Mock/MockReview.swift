import SwiftUI

extension MockReviewItem.Outcome {
  var word: String {
    switch self {
    case .blank:
      String(
        localized: "mockReviewBlank", defaultValue: "Blank", table: "Mock",
        comment:
          "[answer-status] How the learner's answer to one question went, on its row in the mock exam's review list, like \"Question 3 · Biology · Right\"."
      )
    case .partial:
      String(
        localized: "mockReviewPartlyRight", defaultValue: "Partly right", table: "Mock",
        comment:
          "[answer-status] How the learner's answer to one question went, on its row in the mock exam's review list, like \"Question 3 · Biology · Right\"."
      )
    case .right:
      String(
        localized: "mockReviewRight", defaultValue: "Right", table: "Mock",
        comment:
          "[answer-status] How the learner's answer to one question went, on its row in the mock exam's review list, like \"Question 3 · Biology · Right\"."
      )
    case .wrong:
      String(
        localized: "mockReviewWrong", defaultValue: "Wrong", table: "Mock",
        comment:
          "[answer-status] How the learner's answer to one question went, on its row in the mock exam's review list, like \"Question 3 · Biology · Right\"."
      )
    }
  }
}

/// The questions to review, and the header over them, on one list's screen.
@Observable
private final class ReviewRows {
  var shown: Set<String> = []

  func update(_ id: String, isShown: Bool) {
    if isShown {
      shown.insert(id)
    } else {
      shown.remove(id)
    }
  }
}

extension EnvironmentValues {
  @Entry fileprivate var reviewRows: ReviewRows?
}

private let reviewHeader = "questions-to-review"

/// The list holding the questions to review, which folding makes again: it opens where the
/// learner left them. The place settles once its rows stop moving, since a `List` reports no
/// scroll phases; a list taken away by a fold settles nothing, as its task ends with it.
struct ReviewList<Content: View>: View {
  let review: [MockReviewItem]
  @Binding var place: String?
  @ViewBuilder let content: Content

  @State private var rows = ReviewRows()

  var body: some View {
    let shown = rows.shown
    let top = shown.contains(reviewHeader) ? nil : review.first { shown.contains($0.id) }?.id

    ScrollViewReader { proxy in
      ZoonkList {
        content
      }
      .environment(\.reviewRows, rows)
      // At its first size, and again as unfolding resizes it, which scrolls it away.
      .onGeometryChange(for: CGSize.self) {
        $0.size
      } action: { _ in
        if let place {
          proxy.scrollTo(place, anchor: .top)
        }
      }
      .task(id: top) {
        try? await Task.sleep(for: .milliseconds(300))

        if !Task.isCancelled {
          place = top
        }
      }
    }
  }
}

enum MockAnswerFilter: Hashable {
  case outcome(MockReviewItem.Outcome)
  case unsure

  var word: String {
    switch self {
    case .outcome(let outcome): outcome.word
    case .unsure: FactSegments.Fact.unsure.text
    }
  }

  var mark: some View {
    let style: (symbol: String, color: Color) =
      switch self {
      case .outcome(.blank): ("circle", .mutedForeground)
      case .outcome(.partial): ("circle.lefthalf.filled", .mutedForeground)
      case .outcome(.right): ("checkmark", .successText)
      case .outcome(.wrong): ("xmark", .destructiveText)
      case .unsure: ("bookmark.fill", .warningText)
      }
    return Image(systemName: style.symbol)
      .foregroundStyle(style.color)
      .accessibilityHidden(true)
  }
}

struct MockAnswers {
  typealias Outcome = MockReviewItem.Outcome
  static let meter: [Outcome] = [.right, .wrong, .partial, .blank]
  static let unsureOrder: [Outcome] = [.wrong, .blank, .partial, .right]

  let counts: [MockAnswerFilter: Int]
  let selected: MockAnswerFilter
  let groups: [[MockReviewItem]]
  var rows: [MockReviewItem] { groups.flatMap { $0 } }

  init(items: [MockReviewItem], filter: MockAnswerFilter?) {
    let byOutcome = Dictionary(grouping: items, by: \.outcome)
    let unsure = items.filter(\.unsure)
    var counts = Dictionary(
      uniqueKeysWithValues: byOutcome.map {
        (MockAnswerFilter.outcome($0.key), $0.value.count)
      })
    if !unsure.isEmpty { counts[.unsure] = unsure.count }
    self.counts = counts
    let priority: [MockAnswerFilter] = [
      .outcome(.wrong), .outcome(.blank), .outcome(.partial), .unsure, .outcome(.right),
    ]
    selected =
      filter.flatMap { counts[$0] == nil ? nil : $0 }
      ?? priority.first { counts[$0] != nil } ?? .outcome(.right)
    switch selected {
    case .outcome(let outcome):
      let items = byOutcome[outcome] ?? []
      let sections = Dictionary(grouping: items, by: \.section)
      var seen: Set<Int?> = []
      groups = items.compactMap { seen.insert($0.section).inserted ? sections[$0.section] : nil }
    case .unsure:
      let outcomes = Dictionary(grouping: unsure, by: \.outcome)
      groups = Self.unsureOrder.compactMap { outcomes[$0] }
    }
  }

  var parts: [MeterParts.Part] {
    Self.meter.compactMap { outcome in
      guard let count = counts[.outcome(outcome)] else { return nil }
      let fill: MeterParts.Part.Fill =
        switch outcome {
        case .right: .color(.success)
        case .wrong: .color(.destructive)
        case .partial: .color(Color.mutedForeground.opacity(0.7))
        case .blank: .track
        }
      return MeterParts.Part(weight: Double(count), fill: fill)
    }
  }
}

struct MockReviewSection: View {
  @Environment(\.reviewRows) private var visible
  @Environment(\.isPaneSplit) private var isSplit
  let answers: MockAnswers
  let labels: PracticeTrueFalseLabels
  let sections: [MockSection]
  @Binding var opened: Set<String>
  @Binding var reporting: FeedbackContext?
  let select: (MockAnswerFilter) -> Void

  var body: some View {
    let several = sections.count { $0.questions > 0 } > 1
    Section {
      VStack(alignment: .leading, spacing: 12) {
        MeterParts(parts: answers.parts).accessibilityHidden(true)
        PageTabs {
          HStack(spacing: 4) {
            ForEach(MockAnswers.meter, id: \.self) { outcome in
              tab(.outcome(outcome))
            }
            Spacer(minLength: 0)
            tab(.unsure)
          }
        }
      }
      .layoutSectionText()
      .listRowSeparator(.hidden)
      .onScrollVisibilityChange(threshold: 0.5) { visible?.update(reviewHeader, isShown: $0) }

      ForEach(answers.groups, id: \.first?.id) { group in
        if let first = group.first {
          if answers.selected == .unsure {
            countLabel(.outcome(first.outcome), count: group.count, header: true)
              .accessibilityAddTraits(.isHeader)
              .layoutSectionText()
              .rowInsets(.bottom, 0)
              .listRowSeparator(.hidden)
          } else if several, let section = sections.first(where: { $0.index == first.section }) {
            SectionLabel(Text(MockLabels.sectionTitle(section)))
              .rowInsets(.bottom, 0)
              .listRowSeparator(.hidden)
          }
          rows(group, several: several)
        }
      }
    } header: {
      let title = Text("Answers", tableName: "Mock", comment: "The answers in a mock exam's report")
      if isSplit {
        SectionTitle(title)
      } else {
        title.sectionTitleStyle(.pageTitle).resultStepTitle()
      }
    }
  }

  @ViewBuilder
  private func tab(_ filter: MockAnswerFilter) -> some View {
    if let count = answers.counts[filter] {
      let active = answers.selected == filter
      Button {
        select(filter)
      } label: {
        countLabel(filter, count: count)
          .padding(.horizontal, 8)
          .frame(minWidth: 44, minHeight: 36)
          .background(active ? Color.muted : Color.clear, in: .rect(cornerRadius: Radius.md))
          .frame(minHeight: 44)
          .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .accessibilityAddTraits(active ? .isSelected : [])
    }
  }

  private func countLabel(_ filter: MockAnswerFilter, count: Int, header: Bool = false) -> some View
  {
    HStack(spacing: 6) {
      filter.mark
      Text(count, format: .number).typeStyle(header ? .meta.monospaced() : .data)
    }
    .typeStyle(header ? .meta : .rowTitle)
    .foregroundStyle(answers.selected == filter ? Color(.foreground) : .mutedForeground)
    .fixedSize()
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: filter.word))
    .accessibilityValue(Text(count, format: .number))
  }

  private func rows(_ items: [MockReviewItem], several: Bool) -> some View {
    ForEach(items) { item in
      MockAnswerRow(
        item: item, labels: labels,
        section: several ? sections.first { $0.index == item.section } : nil,
        showsBookmark: answers.selected != .unsure && item.unsure,
        expanded: $opened.contains(
          answers.selected == .unsure ? "unsure:\(item.id)" : "review:\(item.id)")
      ) {
        reporting = FeedbackContext(contentID: item.id, contentKind: .item, screen: "mock-review")
      }
      .id(item.id)
      .onScrollVisibilityChange(threshold: 0.5) { visible?.update(item.id, isShown: $0) }
    }
  }
}

private struct MockAnswerRow: View {
  let item: MockReviewItem
  let labels: PracticeTrueFalseLabels
  let section: MockSection?
  let showsBookmark: Bool
  @Binding var expanded: Bool
  let report: () -> Void

  var body: some View {
    let key = item.outcome == .right ? item.learnerAnswer ?? item.correctAnswer : item.correctAnswer
    let correct = TrueFalseWords.savedAnswer(key, format: item.format?.rawValue, labels: labels)
    DisclosureGroup(isExpanded: $expanded) {
      VStack(alignment: .leading, spacing: 12) {
        FactSegments(facts)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        if let set = item.set { ItemSetStimulusView(set: set) }
        ItemSupportView(
          context: item.context, image: item.image, visual: item.visual, isMuted: true)
        if item.outcome != .right,
          let answer = TrueFalseWords.savedAnswer(
            item.learnerAnswer, format: item.format?.rawValue, labels: labels)
        {
          MistakeAnswerRow(text: answer, isRight: false, isLiteral: item.format == .typed)
        }
        if let correct {
          MistakeAnswerRow(text: correct, isRight: true, isLiteral: item.format == .typed)
        }
        if let explanation = item.explanation {
          LessonTextBlocks(explanation).typeStyle(.shortReading)
        }
        HStack {
          if let citation = item.citation { CitationNote(citation: citation) }
          Spacer(minLength: 0)
          ReportProblemMenu(label: Text("Question options", tableName: "Practice"), action: report)
            .labelStyle(.iconOnly)
            .buttonStyle(.ghost.icon.endsRow)
        }
      }
    } label: {
      RowLayout(stacksValue: false, valuePart: .glyphs) {
        MockAnswerFilter.outcome(item.outcome).mark.typeStyle(.rowTitle)
      } words: {
        LessonRichText(item.question)
          .typeStyle(.rowTitle.weight(.regular))
          .lineLimit(expanded ? nil : 2)
          .accessibilityLabel(
            Text(
              verbatim: [
                LessonRichText.spoken(item.question), item.outcome.word,
                item.unsure ? FactSegments.Fact.unsure.text : nil,
              ].compactMap(\.self).joinedFacts())
          )
          .layoutPart(.label, text: Text(verbatim: LessonRichText.spoken(item.question)))
        if !expanded {
          HStack(spacing: 6) {
            Text(item.number, format: .number).typeStyle(.meta.monospaced()).fixedSize()
            if let correct {
              if item.format == .trueFalse {
                Text(
                  "Answer key: \(correct)", tableName: "Mock",
                  comment:
                    "Under a true-or-false question in a mock exam's review: the answer the exam expected, like “Answer key: False”."
                )
              } else {
                Image(systemName: "checkmark").foregroundStyle(Color.successText)
                  .accessibilityLabel(
                    Text(
                      "Right answer", tableName: "Mock",
                      comment: "The correct answer to a mock exam question"))
                if item.format == .typed {
                  Text(verbatim: correct)
                } else {
                  LessonRichText(correct)
                }
              }
            }
          }
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
          .lineLimit(1)
          .layoutPart(.note)
        }
      } value: {
        if showsBookmark { MockAnswerFilter.unsure.mark.typeStyle(.rowTitle) }
      }
      .accessibilityElement(children: .combine)
    }
    .disclosureGroupStyle(.foldUnderLabel)
  }

  private var facts: [String] {
    let place =
      item.total.map { String(localized: MockLabels.questionPlace(number: item.number, total: $0)) }
      ?? String(
        localized: "Question \(item.number)", table: "Mock", locale: .appLanguage,
        comment: "A question by number")
    return [place, section.map(MockLabels.sectionTitle), item.area, item.topic].compactMap(\.self)
  }
}
