import SwiftUI

/// Main's `ListRow`: a leading mark, a title over an optional description, and quiet data at its
/// end, which goes under the words once content stacks, as main's and Android's rows wrap it. It's
/// a row's content, so a `NavigationLink` or a `Button` around it keeps the row's chevron and press.
struct ListRow<Leading: View, Trailing: View>: View {
  let title: Text
  /// Main's `ListRowNumberedTitle`: a place in a list before the title, quiet and mono.
  var number: Int?
  /// The list's highest place, so every number takes its width and the titles start on one edge.
  var highestNumber: Int?
  var description: Text?
  var descriptionFacts: [String]
  var alignment = VerticalAlignment.center
  var stackedLeadingSpacing: CGFloat?
  @ViewBuilder let leading: Leading
  @ViewBuilder let trailing: Trailing

  init(
    _ title: Text, number: Int? = nil, highestNumber: Int? = nil, description: Text? = nil,
    descriptionFacts: [String] = [], alignment: VerticalAlignment = .center,
    stackedLeadingSpacing: CGFloat? = nil,
    @ViewBuilder leading: () -> Leading, @ViewBuilder trailing: () -> Trailing
  ) {
    self.title = title
    self.number = number
    self.highestNumber = highestNumber
    self.description = description
    self.descriptionFacts = descriptionFacts
    self.alignment = alignment
    self.stackedLeadingSpacing = stackedLeadingSpacing
    self.leading = leading()
    self.trailing = trailing()
  }

  var body: some View {
    RowLayout(
      alignment: alignment, hasMark: Leading.self != EmptyView.self,
      stackedMarkSpacing: stackedLeadingSpacing
    ) {
      leading
        .foregroundStyle(.mutedForeground)
    } words: {
      HStack(alignment: .firstTextBaseline, spacing: 6) {
        if let number {
          Text(verbatim: numberLead(number))
            .layoutPart(.lead)
            .typeStyle(.data)
            .capitalsLevel(.data, with: .rowTitle)
            .foregroundStyle(.mutedForeground)
            .accessibilityHidden(true)
        }

        titleText
      }

      if let description {
        description
          .layoutPart(.note, text: description)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
      }
      if !descriptionFacts.isEmpty {
        FactSegments(descriptionFacts)
          .layoutPart(.note)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
      }
    } value: {
      trailing
        .typeStyle(.data)
        .foregroundStyle(.mutedForeground)
    }
  }

  /// "4." padded to the width of the list's "10.", in the mono lead, so the titles share an edge.
  private func numberLead(_ number: Int) -> String {
    let lead = "\(number)."
    let width = highestNumber.map { "\($0).".count } ?? lead.count
    return String(repeating: " ", count: max(0, width - lead.count)) + lead
  }

  @ViewBuilder private var titleText: some View {
    let text = title.layoutPart(.label, text: title).typeStyle(.rowTitle)
      .foregroundStyle(Color(.foreground))

    if let number {
      // One phrase, "3. Title", rather than the number and the title read apart.
      text.accessibilityLabel(Text("\(Text(verbatim: "\(number).")) \(title)"))
    } else {
      text
    }
  }
}

/// The one list row's layout, which `ListRow` and `IconLabeledContent` draw: a mark, the words and
/// a value at the end. Beside one line or a title and its description the mark centers on the
/// words (craft E5); the value centers on the row, level with the chevron the list draws after it
/// (E6). Once content stacks, the value goes under the words, on the title's edge (E1).
struct RowLayout<Mark: View, Words: View, Value: View>: View {
  @Environment(\.stacksContent) private var isStacked

  /// `.firstTextBaseline` puts the mark on the first of three lines or more; the value stays on
  /// the row's center, since it belongs to the whole row (craft E5).
  var alignment = VerticalAlignment.center
  /// A row without a mark starts its words on the list's edge. `ListRow` says so itself: its
  /// mark is styled, and a styled `EmptyView` is another type.
  var hasMark = Mark.self != EmptyView.self
  var stackedMarkSpacing: CGFloat?
  var piece = LayoutPiece.listGroup
  @ViewBuilder let mark: Mark
  @ViewBuilder let words: Words
  @ViewBuilder let value: Value

  var body: some View {
    let markAndWords =
      if isStacked, let stackedMarkSpacing {
        AnyLayout(VStackLayout(alignment: .leading, spacing: stackedMarkSpacing))
      } else {
        AnyLayout(HStackLayout(alignment: alignment, spacing: 12))
      }

    HStack(spacing: 12) {
      markAndWords {
        if hasMark {
          mark
            .markColumn()
            .layoutPart(.mark)
        }

        column
          .frame(maxWidth: .infinity, alignment: .leading)
      }

      if !isStacked {
        shownValue
          .fixedSize()
      }
    }
    .modifier(ListRowTrailing(isRow: true))
    .layoutStacks(isStacked)
    .layoutRow(piece)
  }

  private var column: some View {
    VStack(alignment: .leading, spacing: 1) {
      words

      if isStacked {
        shownValue
      }
    }
    // A button centers the lines of its label; a row's words start on the list's edge.
    .multilineTextAlignment(.leading)
    // A list sized a stacked row beside a picture short at accessibility sizes and cut a line.
    .fixedSize(horizontal: false, vertical: true)
  }

  private var shownValue: some View {
    value
      .layoutPart(.value)
  }
}

extension ListRow where Trailing == EmptyView {
  init(
    _ title: Text, description: Text? = nil, descriptionFacts: [String] = [],
    stackedLeadingSpacing: CGFloat? = nil,
    @ViewBuilder leading: () -> Leading
  ) {
    self.init(
      title, description: description, descriptionFacts: descriptionFacts,
      stackedLeadingSpacing: stackedLeadingSpacing, leading: leading
    ) { EmptyView() }
  }
}

extension ListRow where Leading == EmptyView, Trailing == EmptyView {
  init(_ title: Text, description: Text? = nil, descriptionFacts: [String] = []) {
    self.init(title, description: description, descriptionFacts: descriptionFacts) {
      EmptyView()
    } trailing: {
      EmptyView()
    }
  }
}
