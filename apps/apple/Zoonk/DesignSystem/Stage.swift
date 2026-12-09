import SwiftUI

extension TypeStyle {
  /// Main's stage title at large widths (`lg:text-5xl`).
  static let wideStageTitle = TypeStyle(
    size: 48, relativeTo: .largeTitle, weight: .semibold, tracking: -0.03, lineHeight: 1.1)
  /// Main's stage readout at large widths (`lg:[--readout-size:3.5rem]`).
  static let wideStageReadout = TypeStyle(
    size: 56, relativeTo: .largeTitle, weight: .semibold, tracking: -0.04, isTabular: true)
  /// A number that is the stage's object, such as the Brain Power a call earned (`text-7xl`).
  static let stageObjectReadout = TypeStyle(
    size: 72, relativeTo: .largeTitle, weight: .semibold, tracking: -0.04, isTabular: true)
  /// The same at large widths (`lg:text-8xl`).
  static let wideStageObjectReadout = TypeStyle(
    size: 96, relativeTo: .largeTitle, weight: .semibold, tracking: -0.04, isTabular: true)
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

  /// A number that is the stage's object: 72 on a phone, 96 on a wide stage.
  func stageObjectReadoutStyle() -> some View {
    modifier(StageIsWide { $0 ? .wideStageObjectReadout : .stageObjectReadout })
  }

  /// Main's `StageLabel`: the line under a stage's title, a step larger on a wide screen.
  func stageLabel() -> some View {
    modifier(StageIsWide { $0 ? .wideStageLabel : .reading })
  }
}

extension TypeStyle {
  /// Main's stage label at large widths (`lg:text-xl`).
  fileprivate static let wideStageLabel = TypeStyle(size: 20, relativeTo: .title3, weight: .regular)
}

/// Main's stage: one object, its title, then what it holds, centered on the page.
struct Stage<Object: View, Readouts: View>: View {
  @Environment(\.horizontalSizeClass) private var width
  @Environment(\.verticalSizeClass) private var height

  let title: Text
  let titleWords: String?
  /// A word over the title, such as "Rematch".
  let kicker: Text?
  /// The line right under the title, such as what kind of call it was (main's `StageLabel` beside
  /// its title).
  let detail: Text?
  /// Whether VoiceOver reads the object, as a call's stars, each with what earned it; most objects
  /// are pictures the title already names.
  let objectSpeaks: Bool
  let object: Object
  let readouts: Readouts

  init(
    title: some PageTitleSource, kicker: Text? = nil, detail: Text? = nil,
    objectSpeaks: Bool = false, @ViewBuilder object: () -> Object,
    @ViewBuilder readouts: () -> Readouts
  ) {
    self.title = title.pageTitleText
    self.titleWords = title.pageTitleWords
    self.kicker = kicker
    self.detail = detail
    self.objectSpeaks = objectSpeaks
    self.object = object()
    self.readouts = readouts()
  }

  var body: some View {
    VStack(spacing: isWide ? 40 : 24) {
      object
        .frame(maxWidth: .infinity)
        .accessibilityHidden(!objectSpeaks)

      VStack(spacing: 12) {
        if let kicker {
          Chip(kicker)
        }

        VStack(spacing: 8) {
          title
            .typeStyle(titleStyle)
            .multilineTextAlignment(.center)
            .wholeWords(titleWords, in: titleStyle, alignment: .center)
            .resultStepTitle()

          if let detail {
            detail
              .stageLabel()
              .foregroundStyle(.mutedForeground)
              .multilineTextAlignment(.center)
          }
        }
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

/// Main's `start` stage (Up next, the next level): its line of stops stands a set distance under the
/// header, in a room of its own, so the title under it holds its place; a short window keeps only a
/// little of it.
private struct StageStartRoom: ViewModifier {
  @Environment(\.windowHeight) private var windowHeight

  func body(content: Content) -> some View {
    content
      .frame(minHeight: isShort ? 96 : 160)
      .padding(.top, isShort ? 8 : min(max(32, windowHeight * 0.14), 144))
  }

  private var isShort: Bool { windowHeight > 0 && windowHeight < 36 * 16 }
}

extension View {
  func stageStartRoom() -> some View {
    modifier(StageStartRoom())
  }
}

/// The words of a `start` stage: a chip that says what kind of thing it is, with a quiet value at the
/// line's end, its title and at most one line.
struct StageStartWords: View {
  var chip: Text?
  var value: Text?
  let title: Text
  let titleWords: String?
  var line: String?

  init(chip: Text? = nil, value: Text? = nil, title: some PageTitleSource, line: String? = nil) {
    self.chip = chip
    self.value = value
    self.title = title.pageTitleText
    self.titleWords = title.pageTitleWords
    self.line = line
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      if chip != nil || value != nil {
        HStack(alignment: .center, spacing: 12) {
          if let chip {
            Chip(chip)
          }

          Spacer(minLength: 0)

          value
            .typeStyle(.data)
            .monospacedDigit()
            .foregroundStyle(.mutedForeground)
        }
      }

      title
        .typeStyle(.heroTitle)
        .wholeWords(titleWords, in: .heroTitle, balanced: true)
        .accessibilityAddTraits(.isHeader)

      if let line {
        Text(verbatim: line)
          .typeStyle(.reading)
          .foregroundStyle(.mutedForeground)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    // The list sized it short at accessibility sizes and cut the title to one line.
    .fixedSize(horizontal: false, vertical: true)
    .layoutBlock(.card)
  }
}
