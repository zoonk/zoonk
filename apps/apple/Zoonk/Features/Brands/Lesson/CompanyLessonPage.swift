import SwiftUI

struct CompanyLessonPage: View {
  @Environment(\.horizontalSizeClass) private var sizeClass
  @Environment(\.stacksContent) private var isStacked
  @Environment(BrandsStore.self) private var store

  let play: CompanyLessonPlay
  let step: LessonStep?
  let isInView: Bool
  let panes: PaneSpace.Panes?
  /// The room for words beside code, where the bar still spans the window.
  let beside: PaneSpace.Panes?
  let height: CGFloat
  let barHeight: CGFloat
  let press: () -> Void

  private static let gap: CGFloat = 20
  private static let margin: CGFloat = 16
  private static let besideGap: CGFloat = 48
  /// More than any device keeps clear under a page.
  private static let belowPage: CGFloat = 100
  /// About 90 characters of code.
  private static let codeWidth: CGFloat = 896

  var body: some View {
    if let panes {
      HStack(spacing: 0) {
        scroll { if leads { shown(room: pictureRoom) } else { words } }
          .frame(width: panes.primary)
        scroll {
          if leads { words } else { shown(room: height) }
          after
        }
        .safeAreaPadding(.leading, panes.gap)
        .safeAreaPadding(.bottom, barHeight)
        .frame(maxWidth: .infinity)
      }
      .paneSplit(true)
    } else if let beside, split != nil || place != nil || (picture?.aspectRatio ?? 0) > 1 {
      scroll(maxWidth: .infinity) {
        HStack(alignment: .top, spacing: Self.besideGap) {
          VStack(alignment: .leading, spacing: Self.gap) {
            words
            after
          }
          .frame(width: beside.primary - Self.besideGap, alignment: .leading)
          VStack(alignment: .leading, spacing: Self.gap) { shown(room: pictureRoom) }
            .frame(maxWidth: Self.codeWidth, alignment: .leading)
        }
      }
    } else if let picture {
      scroll {
        PictureOverLine(
          ratio: picture.aspectRatio, room: pictureRoom, gap: Self.gap,
          keepsWidth: isStacked
        ) {
          picture
          wordsUnderPicture
        }
        extras
        after
      }
    } else if place != nil {
      scroll {
        shown(room: height)
        wordsUnderPicture
        after
      }
    } else {
      scroll {
        words
        shown(room: height)
        after
      }
    }
  }

  private var wordsUnderPicture: some View {
    words
      .multilineTextAlignment(sizeClass == .regular ? .center : .leading)
      .frame(maxWidth: .infinity, alignment: sizeClass == .regular ? .center : .leading)
  }

  private var pictureRoom: CGFloat { height - 2 * Self.margin }

  private func scroll(
    maxWidth: CGFloat = 680, @ViewBuilder _ content: () -> some View
  ) -> some View {
    ScrollView {
      VStack(alignment: .leading, spacing: Self.gap) { content() }
        .padding(.vertical, Self.margin)
        .frame(maxWidth: maxWidth, minHeight: step == nil ? height : nil, alignment: .leading)
        .frame(maxWidth: .infinity)
        .scenePadding(.horizontal)
    }
    .scrollBounceBehavior(.basedOnSize)
    // The bar at the top has no ground of its own, so what scrolls stops under it. On a turned phone
    // it still runs to the screen's bottom edge.
    .mask { Rectangle().padding(.bottom, -Self.belowPage) }
    .reportsMoreBelow()
    .transformPreference(BarMoreBelowKey.self) { if !isInView { $0 = false } }
  }

  private var picture: ProductPicture? {
    guard let step else { return nil }
    if case .hook(let hook) = step.content, hook.asksGuess { return nil }
    if play.sorts(on: step) { return nil }
    return step.productPicture(always: true, isInView: isInView, pressRing: press)
  }

  private var split: RichTextBlock.Split? {
    guard case .explanation(let content) = step?.content else { return nil }
    return RichTextBlock.splitAtFigures(content.text)
  }

  /// Drawn where a picture of it would stand.
  private var place: ProductPlace? {
    if case .explanation(let content) = step?.content { content.place } else { nil }
  }

  /// A picture or code takes the pane with the window's height, and its words stand over the bar.
  private var leads: Bool { picture != nil || split != nil || place != nil }

  @ViewBuilder private var words: some View {
    switch step?.content {
    case .explanation(let content):
      if let title = content.title { LessonStepHeading(title: title) }
      line(
        split?.words ?? content.text,
        isHeading: picture == nil && content.title == nil && content.hasFigure)
    case .hook(let hook) where hook.asksGuess:
      LessonQuestionText(text: hook.question ?? "")
    case .activity(let content):
      if let step, play.sorts(on: step) {
        sort(content, on: step, part: .screen)
      } else {
        unsupported
      }
    case .hook(let hook):
      line(hook.text ?? "", isHeading: picture == nil && hook.visual != nil)
    case nil:
      done
    default:
      unsupported
    }
  }

  @ViewBuilder private var unsupported: some View {
    UnsupportedStepMessage()
    UpdateOffer()
      .buttonStyle(.outline)
      .controlSize(.large)
  }

  /// The app's own sort, which this lesson asks as a guess.
  private func sort(
    _ content: ActivityStepContent, on step: LessonStep, part: LessonStepPart
  ) -> some View {
    ActivityStepView(
      step: step, content: content,
      context: LessonStepContext(
        lessonId: play.lesson.id, answer: play.answer(on: step), result: play.result(of: step),
        isLocked: play.result(of: step) != nil, waitsForPicture: false,
        select: { play.answer($0, on: step) }, resolveSpoken: { _ in }, check: nil,
        complete: { play.answer($0, on: step) }),
      part: part
    )
    .environment(play.work(on: step))
    .environment(\.takesPickKeys, isInView)
  }

  /// Why it's so, and the place the screen is about: under the words where those stand beside it.
  @ViewBuilder private var after: some View {
    if let split, !split.after.isEmpty { line(split.after, isHeading: false) }
    if let step, let action = play.action(on: step) {
      ProductPlaceLink(action: action, pressed: play.openedProduct)
    }
  }

  @ViewBuilder private func line(_ text: String, isHeading: Bool) -> some View {
    if isHeading {
      QuestionTitle(text: text)
        .fixedSize(horizontal: false, vertical: true)
    } else if RichTextBlock.parse(text).contains(where: \.isFigureOrList) {
      LessonTextBlocks(text, canCopy: true)
        .typeStyle(.lessonText)
        .foregroundStyle(Color(.foreground))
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
      Text(verbatim: isCourseDone ? play.lesson.course.title : play.lesson.title)
        .typeStyle(.pageTitle)
        .foregroundStyle(Color(.foreground))
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityAddTraits(.isHeader)
      if play.lesson.course.isCourse {
        CourseMeter(progress: store.finishedLessons.progress(in: play.lesson.course))
          .frame(width: 176)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }

  private var isCourseDone: Bool { play.lesson.course.isCourse && play.lesson.next == nil }

  @ViewBuilder private func shown(room: CGFloat) -> some View {
    if let picture {
      picture.pictureFrame(aspectRatio: picture.aspectRatio, maxHeight: room)
    }
    if let place { ProductPlaceDrawing(place: place) }
    extras
    if let step, case .hook(let hook) = step.content, hook.asksGuess {
      options(hook.options ?? [], of: step)
    }
  }

  @ViewBuilder private var extras: some View {
    switch step?.content {
    case .explanation(let content):
      if let split {
        LessonTextBlocks(split.figures, canCopy: true)
          .typeStyle(.lessonText)
          .foregroundStyle(Color(.foreground))
      }
      visual(content.visual)
      if let compare = content.compare { WaysCompared(compare: compare) }
    case .activity(let content):
      if let step, play.sorts(on: step) { sort(content, on: step, part: .turn) }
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
      options: step.listed(options),
      selectedId: play.pick(on: step), isChecked: result != nil, pickedCorrect: result?.isCorrect,
      isLocked: result != nil, takesNumberKeys: isInView, isGuess: true
    ) { play.answer(.hookGuess(optionId: $0), on: step) }
  }
}

extension ExplanationContent {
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

extension RichTextBlock {
  fileprivate var isFigureOrList: Bool {
    if case .paragraph = self { false } else { true }
  }
}
