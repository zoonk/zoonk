import SwiftUI

struct WholeLessonLabel: View {
  var body: some View {
    Label {
      Text(
        "See the whole lesson", tableName: "Brands",
        comment:
          "A small button at the top of a company's lesson, which opens all its screens on one page."
      )
    } icon: {
      Image(systemName: "scroll")
    }
  }
}

/// Every screen of a lesson under each other, to skim it first or to find a command again. Nothing
/// on it is asked or counted: a guess and a sort show their answers.
struct CompanyLessonWhole: View {
  let lesson: CompanyLesson
  let close: () -> Void

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: 36) {
          Text(verbatim: lesson.title)
            .typeStyle(.pageTitle)
            .foregroundStyle(Color(.foreground))
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityAddTraits(.isHeader)
          ForEach(Array(lesson.steps.enumerated()), id: \.element.id) { index, step in
            CompanyLessonWholeStep(step: step, number: index + 1)
          }
        }
        .padding(.vertical, 16)
        .frame(maxWidth: 680, alignment: .leading)
        .frame(maxWidth: .infinity)
        .scenePadding(.horizontal)
      }
      .navigationTitle(Text(verbatim: lesson.title))
      .toolbarTitleDisplayMode(.inline)
      // The page starts with it.
      .toolbar(removing: .title)
      .sheetClose(close)
    }
    .playsVideos(about: lesson.title, from: lesson.brand.videoSite)
    .environment(\.contentLocale, formattingLocale(lesson.course.language))
    .presentationSizing(.page)
    .zoonkSheet()
  }
}

private struct CompanyLessonWholeStep: View {
  @Environment(\.horizontalSizeClass) private var sizeClass
  @Environment(\.stacksContent) private var isStacked
  @Environment(\.windowHeight) private var windowHeight
  @State private var isInView = false

  let step: LessonStep
  let number: Int

  var body: some View {
    let isBeside = sizeClass == .regular && !isStacked
    let layout =
      isBeside
      ? AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 12))
      : AnyLayout(VStackLayout(alignment: .leading, spacing: 6))

    layout {
      Text(number, format: .number)
        .typeStyle(.data)
        .foregroundStyle(.faint)
        .frame(minWidth: isBeside ? 20 : nil, alignment: .leading)
        .accessibilityHidden(true)
      screen
    }
  }

  private var screen: some View {
    VStack(alignment: .leading, spacing: 16) {
      switch step.content {
      case .explanation(let content): explanation(content)
      case .hook(let hook) where hook.asksGuess: guess(hook)
      case .hook(let hook):
        CompanyLessonText(text: hook.text ?? "", style: .lessonLine)
        picture
        CompanyLessonVisual(visual: hook.visual)
      case .activity(let content): sort(content)
      default: UnsupportedStepMessage()
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .onScrollVisibilityChange { isInView = $0 }
  }

  @ViewBuilder private func explanation(_ content: ExplanationContent) -> some View {
    let split = RichTextBlock.splitAtFigures(content.text)
    let heading = content.title ?? (content.headsFigure ? content.text : nil)

    if let heading { QuestionTitle(text: heading) }
    picture
    if heading != content.text {
      CompanyLessonText(text: split?.words ?? content.text, style: .lessonLine)
    }
    CompanyLessonFigures(content: content)
    if let split, !split.after.isEmpty { why(split.after) }
    if let action = content.action { ProductPlaceLink(action: action) }
  }

  @ViewBuilder private func guess(_ hook: HookContent) -> some View {
    LessonQuestionText(text: hook.question ?? "")
    picture
    CompanyLessonVisual(visual: hook.visual)
    LessonOptionList(
      options: step.listed(hook.options ?? []), selectedId: nil, isChecked: true, isLocked: true,
      takesNumberKeys: false, isGuess: true
    ) { _ in }
    if let reveal = hook.reveal { why(reveal) }
  }

  @ViewBuilder private func sort(_ content: ActivityStepContent) -> some View {
    if let fields = try? content.fields(as: CategorizeFields.self) {
      QuestionTitle(text: content.prompt)
      ForEach(fields.groups) { group in
        VStack(alignment: .leading, spacing: 12) {
          LessonRichText(group.label)
            .typeStyle(.reading.weight(.semibold))
            .accessibilityAddTraits(.isHeader)
          ForEach(fields.items.filter { $0.groupId == group.id }) { item in
            VStack(alignment: .leading, spacing: 2) {
              LessonRichText(item.text)
              LessonRichText(item.why).foregroundStyle(.mutedForeground)
            }
            .accessibilityElement(children: .combine)
          }
        }
        .typeStyle(.reading)
        .foregroundStyle(Color(.foreground))
        .fixedSize(horizontal: false, vertical: true)
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .panel()
      }
      if let explanation = content.check.explanation { why(explanation) }
    } else {
      UnsupportedStepMessage()
    }
  }

  @ViewBuilder private var picture: some View {
    if let picture = step.productPicture(
      always: true, isInView: isInView, isOpening: number == 1, pressRing: nil)
    {
      picture.pictureFrame(
        aspectRatio: picture.aspectRatio, maxHeight: windowHeight * 0.55, alignment: .leading)
    }
  }

  private func why(_ text: String) -> some View {
    CompanyLessonText(text: text, style: .lessonContext, color: .mutedForeground)
  }
}
