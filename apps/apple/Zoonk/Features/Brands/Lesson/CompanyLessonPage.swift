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
  private static let besideWidth: CGFloat = 1344

  var body: some View {
    if let panes {
      HStack(spacing: 0) {
        scroll(inMiddleOf: isInMiddle ? height : nil) {
          if leads { shown(room: pictureRoom) } else { words }
        }
        .frame(width: panes.primary)
        scroll(inMiddleOf: isInMiddle ? height - barHeight : nil) {
          if leads { words } else { shown(room: height) }
          after
        }
        .safeAreaPadding(.leading, panes.gap)
        .safeAreaPadding(.bottom, barHeight)
        .frame(maxWidth: .infinity)
      }
      .paneSplit(true)
    } else if let sides {
      scroll(maxWidth: Self.besideWidth, inMiddleOf: height) {
        HStack(alignment: split == nil ? .center : .top, spacing: Self.besideGap) {
          VStack(alignment: .leading, spacing: Self.gap) {
            words
            after
          }
          .frame(width: sides.primary - Self.besideGap, alignment: .leading)
          VStack(alignment: .leading, spacing: Self.gap) { shown(room: pictureRoom) }
            .frame(maxWidth: .infinity, alignment: .leading)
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
    } else {
      scroll(
        spacing: isSaid ? (isWide ? 36 : 28) : Self.gap,
        inMiddleOf: isInMiddle ? height : nil
      ) {
        words
        shown(room: height)
        after
      }
    }
  }

  /// Words on one side, and the code or the wide picture they're about on the other.
  private var sides: PaneSpace.Panes? {
    hasLongFigures || (picture?.aspectRatio ?? 0) > 1 ? beside : nil
  }

  private var isInMiddle: Bool { isSaid || step == nil }

  private var isWide: Bool { sizeClass == .regular && panes == nil }

  private var wordsUnderPicture: some View {
    words
      .multilineTextAlignment(sizeClass == .regular ? .center : .leading)
      .frame(maxWidth: .infinity, alignment: sizeClass == .regular ? .center : .leading)
  }

  private var pictureRoom: CGFloat { height - 2 * Self.margin }

  private func scroll(
    maxWidth: CGFloat = 680, spacing: CGFloat = gap, inMiddleOf room: CGFloat? = nil,
    @ViewBuilder _ content: () -> some View
  ) -> some View {
    ScrollView {
      VStack(alignment: .leading, spacing: spacing) { content() }
        .padding(.vertical, Self.margin)
        .frame(maxWidth: maxWidth, minHeight: room, alignment: .leading)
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

  /// More than stands under its words, so it stands beside them where there's room.
  private var hasLongFigures: Bool { split?.isBrief == false }

  /// With nothing to show but a small drawing or a little code, a line is said in large type.
  private var isSaid: Bool {
    guard case .explanation(let content) = step?.content, picture == nil, !content.headsFigure
    else { return false }
    return split?.isBrief ?? !RichTextBlock.parse(content.text).contains(where: \.isFigure)
  }

  /// A picture or code takes the pane with the window's height, and its words stand over the bar.
  private var leads: Bool { picture != nil || hasLongFigures }

  /// Under the lesson's title, on its first screen.
  @ViewBuilder private var words: some View {
    if step != nil, step?.id == play.lesson.steps.first?.id {
      let isCentered = sizeClass == .regular && picture != nil && sides == nil

      VStack(alignment: isCentered ? .center : .leading, spacing: isSaid ? (isWide ? 16 : 12) : 6) {
        Text(verbatim: play.lesson.title)
          .typeStyle(.reading)
          .foregroundStyle(.mutedForeground)
          .fixedSize(horizontal: false, vertical: true)
          // The bar says it.
          .accessibilityHidden(true)
        said
      }
    } else {
      said
    }
  }

  @ViewBuilder private var said: some View {
    switch step?.content {
    case .explanation(let content):
      if content.headsFigure {
        title(content.text)
      } else if isSaid {
        CompanyLessonText(
          text: split?.words ?? content.text, style: isWide ? .wideSaid : .said, isBalanced: true)
      } else {
        CompanyLessonText(
          text: split?.words ?? content.text, style: sides == nil ? .lessonLine : .besideLine)
      }
    case .hook(let hook) where hook.asksGuess:
      LessonQuestionText(text: hook.question ?? "")
    case .activity(let content):
      if let step, play.sorts(on: step) {
        sort(content, on: step, part: .screen)
      } else {
        unsupported
      }
    case .hook(let hook):
      if picture == nil, hook.visual != nil {
        title(hook.text ?? "")
      } else {
        CompanyLessonText(text: hook.text ?? "", style: .lessonLine)
      }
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
    if let split, !split.after.isEmpty {
      CompanyLessonText(
        text: split.after, style: sides == nil ? .lessonContext : .lessonText,
        color: .mutedForeground)
    }
    if let step, let action = play.action(on: step) {
      ProductPlaceLink(action: action, pressed: play.openedProduct)
    }
  }

  private func title(_ text: String) -> some View {
    QuestionTitle(text: text)
      .fixedSize(horizontal: false, vertical: true)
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
    if case .explanation(let content) = step?.content, let place = content.place {
      ProductPlaceDrawing(place: place)
    }
    extras
    if let step, case .hook(let hook) = step.content, hook.asksGuess {
      options(hook.options ?? [], of: step)
    }
  }

  @ViewBuilder private var extras: some View {
    switch step?.content {
    case .explanation(let content):
      CompanyLessonFigures(content: content)
    case .activity(let content):
      if let step, play.sorts(on: step) { sort(content, on: step, part: .turn) }
    case .hook(let hook):
      CompanyLessonVisual(visual: hook.visual)
    default:
      EmptyView()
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
