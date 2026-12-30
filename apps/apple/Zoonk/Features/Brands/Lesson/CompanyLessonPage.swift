import SwiftUI

/// One screen of a company's lesson: a real picture as large as its one line allows, or the line over
/// bars, ways compared or a guess. A wide or open screen has the two side by side.
struct CompanyLessonPage: View {
  @Environment(\.horizontalSizeClass) private var sizeClass
  @Environment(\.stacksContent) private var isStacked

  let play: CompanyLessonPlay
  /// Nil on the screen after the last one, which says it's done.
  let step: LessonStep?
  let isInView: Bool
  let panes: PaneSpace.Panes?
  let height: CGFloat
  /// The bar's, where it stands over the trailing pane alone.
  let barHeight: CGFloat
  /// Pressing the ringed part of the picture.
  let press: () -> Void

  private static let gap: CGFloat = 20
  private static let margin: CGFloat = 16

  var body: some View {
    if let panes {
      HStack(spacing: 0) {
        scroll { if picture == nil { words } else { shown(room: height - 2 * Self.margin) } }
          .frame(width: panes.primary)
        scroll { if picture == nil { shown(room: height) } else { words } }
          .safeAreaPadding(.leading, panes.gap)
          .safeAreaPadding(.bottom, barHeight)
          .frame(maxWidth: .infinity)
      }
      .paneSplit(true)
    } else if let picture {
      scroll {
        PictureOverLine(
          ratio: picture.aspectRatio, room: height - 2 * Self.margin, gap: Self.gap,
          keepsWidth: isStacked
        ) {
          picture
          words
            .multilineTextAlignment(sizeClass == .regular ? .center : .leading)
            .frame(maxWidth: .infinity, alignment: sizeClass == .regular ? .center : .leading)
        }
        extras
      }
    } else {
      scroll {
        words
        shown(room: height)
      }
    }
  }

  private func scroll(@ViewBuilder _ content: () -> some View) -> some View {
    ScrollView {
      VStack(alignment: .leading, spacing: Self.gap) { content() }
        .padding(.vertical, Self.margin)
        .frame(maxWidth: 680, minHeight: step == nil ? height : nil, alignment: .leading)
        .frame(maxWidth: .infinity)
        .scenePadding(.horizontal)
    }
    .scrollBounceBehavior(.basedOnSize)
    .reportsMoreBelow()
    .transformPreference(BarMoreBelowKey.self) { if !isInView { $0 = false } }
  }

  private var picture: ProductPicture? {
    guard let step else { return nil }
    if case .hook(let hook) = step.content, hook.asksGuess { return nil }
    return step.productPicture(always: true, isInView: isInView, press: press)
  }

  @ViewBuilder private var words: some View {
    switch step?.content {
    case .explanation(let content):
      if let title = content.title { LessonStepHeading(title: title) }
      line(content.text, isHeading: picture == nil && content.title == nil && content.hasFigure)
    case .hook(let hook) where hook.asksGuess:
      QuestionTitle(text: hook.question ?? "")
        .fixedSize(horizontal: false, vertical: true)
    case .hook(let hook):
      line(hook.text ?? "", isHeading: picture == nil && hook.visual != nil)
    case nil:
      done
    default:
      UnsupportedStepMessage()
      UpdateOffer()
        .buttonStyle(.outline)
        .controlSize(.large)
    }
  }

  @ViewBuilder private func line(_ text: String, isHeading: Bool) -> some View {
    if isHeading {
      QuestionTitle(text: text)
        .fixedSize(horizontal: false, vertical: true)
    } else {
      // One text rather than blocks, which would fill the width and leave a short line off center.
      LessonRichText(text)
        .typeStyle(.lessonText)
        .foregroundStyle(Color(.foreground))
        .fixedSize(horizontal: false, vertical: true)
    }
  }

  private var done: some View {
    VStack(spacing: 16) {
      Image(systemName: "checkmark")
        .typeStyle(.heroTitle.symbol())
        .foregroundStyle(.success)
        .accessibilityHidden(true)
      Text(verbatim: play.lesson.title)
        .typeStyle(.pageTitle)
        .foregroundStyle(Color(.foreground))
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityAddTraits(.isHeader)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }

  @ViewBuilder private func shown(room: CGFloat) -> some View {
    if let picture {
      picture.pictureFrame(aspectRatio: picture.aspectRatio, maxHeight: room)
    }
    extras
    if let step, case .hook(let hook) = step.content, hook.asksGuess {
      options(hook.options ?? [], of: step)
    }
  }

  @ViewBuilder private var extras: some View {
    switch step?.content {
    case .explanation(let content):
      visual(content.visual)
      if let compare = content.compare { WaysCompared(compare: compare) }
    case .hook(let hook):
      visual(hook.visual)
    default:
      EmptyView()
    }
  }

  @ViewBuilder private func visual(_ visual: LessonVisual?) -> some View {
    if case .chart(let chart) = visual, chart.isPlain {
      PlainBars(chart: chart)
    } else if let visual {
      LessonVisualView(visual: visual)
    }
  }

  private func options(_ options: [HookContent.Option], of step: LessonStep) -> some View {
    let result = play.result(of: step)

    return LessonOptionList(
      options: options.map {
        LessonOption(
          id: $0.id, text: $0.text, isCorrect: $0.isCorrect, pictureAlt: $0.picture?.alt,
          picture: step.optionPictures[$0.id])
      },
      selectedId: play.pick(on: step), isChecked: result != nil, pickedCorrect: result?.isCorrect,
      isLocked: result != nil, takesNumberKeys: isInView, isGuess: true
    ) { play.pick($0, on: step) }
  }
}

extension ExplanationContent {
  /// Something under the words that they say the meaning of.
  fileprivate var hasFigure: Bool { visual != nil || compare != nil }
}

/// The picture takes all the room its line leaves, and never less than half of it. With `keepsWidth`,
/// for someone whose text is large, it's as wide as the page, which scrolls.
private struct PictureOverLine: Layout {
  let ratio: Double
  let room: CGFloat
  let gap: CGFloat
  let keepsWidth: Bool

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.width ?? 0
    let line = lineHeight(subviews, width: width)
    return CGSize(
      width: width, height: picture(width: width, line: line).height + (line > 0 ? gap : 0) + line)
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    let line = lineHeight(subviews, width: bounds.width)
    let size = picture(width: bounds.width, line: line)
    subviews.first?.place(
      at: CGPoint(x: bounds.midX - size.width / 2, y: bounds.minY), proposal: ProposedViewSize(size)
    )

    var y = bounds.minY + size.height + gap
    for subview in subviews.dropFirst() {
      let part = subview.sizeThatFits(ProposedViewSize(width: bounds.width, height: nil))
      subview.place(
        at: CGPoint(x: bounds.minX, y: y),
        proposal: ProposedViewSize(width: bounds.width, height: part.height))
      y += part.height + gap
    }
  }

  private func lineHeight(_ subviews: Subviews, width: CGFloat) -> CGFloat {
    let parts = subviews.dropFirst().map {
      $0.sizeThatFits(ProposedViewSize(width: width, height: nil)).height
    }
    return parts.reduce(0, +) + gap * CGFloat(max(parts.count - 1, 0))
  }

  private func picture(width: CGFloat, line: CGFloat) -> CGSize {
    let height =
      keepsWidth ? width / ratio : min(max(room - line - gap, room / 2), width / ratio)
    return CGSize(width: height * ratio, height: height)
  }
}
