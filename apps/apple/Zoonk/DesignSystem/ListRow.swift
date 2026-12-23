import SwiftUI

enum RowValuePart {
  case inferred
  case text(Text)
  case glyphs
  case declared

  @MainActor @ViewBuilder func report(_ content: some View) -> some View {
    switch self {
    case .inferred: content.layoutPart(.value)
    case .text(let text): content.layoutPart(.value, text: text)
    case .glyphs: content.layoutPart(.value, words: false)
    case .declared: content
    }
  }
}

/// Main's `ListRow`: a leading mark, a title over an optional description, and quiet data at its
/// end, which goes under the words once content stacks, as main's and Android's rows wrap it. It's
/// a row's content, so a `RowLink` or a `Button` around it keeps the row's chevron and press.
struct ListRow<Leading: View, Trailing: View>: View {
  let title: Text
  let titleWords: String?
  /// Main's `ListRowNumberedTitle`: a place in a list before the title, quiet and mono.
  var number: Int?
  var titleStyle: TypeStyle
  var description: Text?
  var descriptionFacts: [String]
  /// A last quiet line under the facts, such as how a task's last try went.
  var footnote: Text?
  var alignment = VerticalAlignment.center
  var stackedLeadingSpacing: CGFloat?
  /// A mark alone, such as a dot, stays at the row's end: it takes no room from the words.
  var stacksValue: Bool
  var valuePart: RowValuePart
  var hasMark: Bool
  @ViewBuilder let leading: Leading
  @ViewBuilder let trailing: Trailing

  init(
    _ title: some PageTitleSource, number: Int? = nil, titleStyle: TypeStyle = .rowTitle,
    description: Text? = nil, descriptionFacts: [String] = [], footnote: Text? = nil,
    alignment: VerticalAlignment = .center,
    stackedLeadingSpacing: CGFloat? = nil, stacksValue: Bool = true,
    valuePart: RowValuePart = .inferred, hasMark: Bool? = nil,
    @ViewBuilder leading: () -> Leading, @ViewBuilder trailing: () -> Trailing
  ) {
    self.title = title.pageTitleText
    self.titleWords = title.pageTitleWords
    self.number = number
    self.titleStyle = titleStyle
    self.description = description
    self.descriptionFacts = descriptionFacts
    self.footnote = footnote
    self.alignment = alignment
    self.stackedLeadingSpacing = stackedLeadingSpacing
    self.stacksValue = stacksValue
    self.valuePart = valuePart
    self.hasMark = hasMark ?? (Leading.self != EmptyView.self)
    self.leading = leading()
    self.trailing = trailing()
  }

  var body: some View {
    RowLayout(
      alignment: alignment, hasMark: hasMark,
      stackedMarkSpacing: stackedLeadingSpacing, stacksValue: stacksValue, valuePart: valuePart
    ) {
      leading
        .foregroundStyle(.mutedForeground)
    } words: {
      HStack(alignment: .firstTextBaseline, spacing: 6) {
        if let number {
          Text(verbatim: "\(number).")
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
      if let footnote {
        footnote
          .layoutPart(.note, text: footnote)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
      }
    } value: {
      trailing
        .typeStyle(.data)
        .foregroundStyle(.mutedForeground)
    }
  }

  @ViewBuilder private var titleText: some View {
    let text = title.layoutPart(.label, text: title).typeStyle(titleStyle)
      .foregroundStyle(Color(.foreground))
      .wholeWords(titleWords, in: titleStyle)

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
  var stacksValue = true
  var piece = LayoutPiece.listGroup
  var valuePart = RowValuePart.inferred
  @ViewBuilder let mark: Mark
  @ViewBuilder let words: Words
  @ViewBuilder let value: Value

  var body: some View {
    let markAndWords =
      if isStacked, let stackedMarkSpacing {
        AnyLayout(VStackLayout(alignment: .leading, spacing: stackedMarkSpacing))
      } else {
        AnyLayout(HStackLayout(alignment: alignment, spacing: MarkColumnMetrics.gap))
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

      if !isStacked || !stacksValue {
        shownValue
          .fixedSize()
      }
    }
    .modifier(ListRowTrailing())
    .layoutStacks(isStacked && stacksValue)
    .layoutRow(piece)
  }

  private var column: some View {
    VStack(alignment: .leading, spacing: 1) {
      words

      if isStacked && stacksValue {
        shownValue
      }
    }
    // A button centers the lines of its label; a row's words start on the list's edge.
    .multilineTextAlignment(.leading)
    // A list sized a stacked row beside a picture short at accessibility sizes and cut a line.
    .fixedSize(horizontal: false, vertical: true)
  }

  private var shownValue: some View {
    valuePart.report(value)
  }
}

extension ListRow where Trailing == EmptyView {
  init(
    _ title: some PageTitleSource, titleStyle: TypeStyle = .rowTitle, description: Text? = nil,
    descriptionFacts: [String] = [], stackedLeadingSpacing: CGFloat? = nil,
    @ViewBuilder leading: () -> Leading
  ) {
    self.init(
      title, titleStyle: titleStyle, description: description, descriptionFacts: descriptionFacts,
      stackedLeadingSpacing: stackedLeadingSpacing, leading: leading
    ) { EmptyView() }
  }
}

extension ListRow where Leading == EmptyView, Trailing == EmptyView {
  init(_ title: some PageTitleSource, description: Text? = nil, descriptionFacts: [String] = []) {
    self.init(title, description: description, descriptionFacts: descriptionFacts) {
      EmptyView()
    } trailing: {
      EmptyView()
    }
  }
}
