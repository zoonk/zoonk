import SwiftUI

extension TypeStyle {
  /// Main's stage title at large widths (`lg:text-5xl`).
  static let wideStageTitle = TypeStyle(
    size: 48, relativeTo: .largeTitle, weight: .semibold, tracking: -0.03, lineHeight: 1.1)
  /// Main's stage readout at large widths (`lg:[--readout-size:3.5rem]`).
  static let wideStageReadout = TypeStyle(
    size: 56, relativeTo: .largeTitle, weight: .semibold, tracking: -0.04, isTabular: true)
}

/// Main's stage at `lg`: a regular width and height, where the stage's type and room grow.
private struct StageIsWide: ViewModifier {
  @Environment(\.horizontalSizeClass) private var width
  @Environment(\.verticalSizeClass) private var height

  let apply: (Bool) -> TypeStyle

  func body(content: Content) -> some View {
    content.typeStyle(apply(width == .regular && height == .regular))
  }
}

extension View {
  /// A stage readout's number: 40 on a phone, 56 on a wide stage.
  func stageReadoutStyle() -> some View {
    modifier(StageIsWide { $0 ? .wideStageReadout : .momentReadout })
  }
}

/// Main's stage: one object, its title, then what it holds, centered on the page.
struct Stage<Object: View, Readouts: View>: View {
  @Environment(\.horizontalSizeClass) private var width
  @Environment(\.verticalSizeClass) private var height

  let title: Text
  let titleWords: String?
  /// A word over the title, such as "Rematch".
  let kicker: Text?
  let object: Object
  let readouts: Readouts

  init(
    title: some PageTitleSource, kicker: Text? = nil, @ViewBuilder object: () -> Object,
    @ViewBuilder readouts: () -> Readouts
  ) {
    self.title = title.pageTitleText
    self.titleWords = title.pageTitleWords
    self.kicker = kicker
    self.object = object()
    self.readouts = readouts()
  }

  var body: some View {
    VStack(spacing: isWide ? 40 : 24) {
      object
        .frame(maxWidth: .infinity)
        .accessibilityHidden(true)

      VStack(spacing: 12) {
        if let kicker {
          Chip(kicker)
        }

        title
          .typeStyle(titleStyle)
          .multilineTextAlignment(.center)
          .wholeWords(titleWords, in: titleStyle, alignment: .center)
          .accessibilityAddTraits(.isHeader)
      }

      readouts
    }
    .frame(maxWidth: .infinity)
  }

  private var isWide: Bool { width == .regular && height == .regular }

  private var titleStyle: TypeStyle { isWide ? .wideStageTitle : .heroTitle }
}

/// Main's stage `Readout`: a drawn value over its words.
struct StageReadout<Value: View>: View {
  let label: Text
  @ViewBuilder let value: Value

  var body: some View {
    VStack(spacing: 8) {
      ZStack {
        Text(verbatim: "0")
          .stageReadoutStyle()
          .hidden()
        value
      }
      .frame(minHeight: 44)
      .accessibilityHidden(true)
      label
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
        .multilineTextAlignment(.center)
    }
    .layoutBlock(.readout, text: label)
    .accessibilityElement(children: .combine)
  }
}

/// A row of stage readouts; a line that must stand alone (a rematch) takes a row of its own.
struct StageReadouts<Content: View>: View {
  @Environment(\.horizontalSizeClass) private var width
  @Environment(\.verticalSizeClass) private var height

  @ViewBuilder let content: Content

  var body: some View {
    FlowLayout(
      spacing: width == .regular && height == .regular ? 56 : 32, alignment: .top,
      rowAlignment: .center, rowSpacing: 16
    ) {
      content
    }
    .frame(maxWidth: .infinity)
  }
}

struct StageBrainPower: View {
  let points: Int

  var body: some View {
    StageReadout(
      label: Text(
        "Brain Power", tableName: "Session", comment: "Beside the Brain Power a task earned")
    ) {
      EarnedNumber(value: points)
        .stageReadoutStyle()
        .foregroundStyle(.brainText)
    }
    .accessibilityLabel(
      Text(
        "+\(points) Brain Power", tableName: "Session",
        comment: "Spoken: the Brain Power a task earned"))
  }
}

/// A time as a stage readout, "6 min", never under a minute, its number as large as the Brain
/// Power beside it.
struct StageTimeReadout: View {
  let minutes: Int
  let label: Text

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight
  @Environment(\.horizontalSizeClass) private var width
  @Environment(\.verticalSizeClass) private var height

  var body: some View {
    StageReadout(label: label) {
      BigQuantity.text(studyDuration(minutes: max(1, minutes)), unitFont: unitFont)
        .stageReadoutStyle()
        .foregroundStyle(Color(.foreground))
    }
  }

  /// Main's `max(0.45em, 0.8125rem)` beside the readout.
  private var unitFont: Font {
    BigQuantity.unitFont(
      dynamicTypeSize: dynamicTypeSize, legibilityWeight: legibilityWeight,
      beside: width == .regular && height == .regular ? .wideStageReadout : .momentReadout)
  }
}
