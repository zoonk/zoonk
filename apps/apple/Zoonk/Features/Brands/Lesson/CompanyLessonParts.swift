import SwiftUI

/// What to do or notice, or why, in a company's lesson.
struct CompanyLessonText: View {
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight

  let text: String
  let style: TypeStyle
  var color = Color(.foreground)
  var isBalanced = false

  var body: some View {
    Group {
      if RichTextBlock.parse(text).contains(where: \.isFigureOrList) {
        LessonTextBlocks(text, canCopy: true)
      } else if isBalanced {
        LessonRichText(text)
          .fixedSize(horizontal: false, vertical: true)
          .balancedLines(atLeast: widestWord)
      } else {
        // One text rather than blocks, which would fill the width and leave a short line off center.
        LessonRichText(text)
          .fixedSize(horizontal: false, vertical: true)
      }
    }
    .typeStyle(style)
    .foregroundStyle(color)
    .environment(\.inlineCodeColor, color)
  }

  /// As if it were all code, whose letters are the widest, so a name never breaks to even the lines.
  private var widestWord: CGFloat {
    text.matches(of: /(?:`[^`]*`|\S)+/)
      .map {
        style.monospaced().width(
          of: String($0.output), dynamicTypeSize: dynamicTypeSize, legibility: legibilityWeight)
      }
      .max() ?? 0
  }
}

/// The code, the chart and the ways compared on a screen of a company's lesson.
struct CompanyLessonFigures: View {
  let content: ExplanationContent

  var body: some View {
    if let split = RichTextBlock.splitAtFigures(content.text) {
      LessonTextBlocks(split.figures, canCopy: true)
        .typeStyle(.lessonText)
        .foregroundStyle(Color(.foreground))
    }
    CompanyLessonVisual(visual: content.visual)
    if let compare = content.compare { WaysCompared(compare: compare) }
  }
}

struct CompanyLessonVisual: View {
  let visual: LessonVisual?

  var body: some View {
    if case .chart(let chart) = visual, chart.isPlain {
      PlainBars(chart: chart)
    } else if let visual {
      LessonVisualView(visual: visual)
    }
  }
}

extension LessonStep {
  /// What a screen of a company's lesson says, without the code or the table under it.
  var saidFirst: String {
    let text: String? =
      switch content {
      case .explanation(let content):
        RichTextBlock.splitAtFigures(content.text)?.words ?? content.text
      case .hook(let hook): hook.question ?? hook.text
      case .activity(let activity): activity.prompt
      default: nil
      }
    return LessonRichText.typeset(text ?? "").said
  }
}

extension ExplanationContent {
  /// Its line is the title of a chart or of the ways compared.
  var headsFigure: Bool { visual != nil || compare != nil }
}

extension RichTextBlock {
  var isFigure: Bool {
    switch self {
    case .code, .table: true
    case .list, .paragraph: false
    }
  }

  fileprivate var isFigureOrList: Bool {
    if case .paragraph = self { false } else { true }
  }
}

extension Brand {
  /// Who a video of its lesson says is showing it.
  var videoSite: URL { URL(string: "https://\(slug).zoonk.app") ?? .zoonkSite }
}
