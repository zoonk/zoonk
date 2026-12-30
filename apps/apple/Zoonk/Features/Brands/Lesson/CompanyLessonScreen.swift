import SwiftUI

/// A lesson on a company's page, for anyone: it plays on the device alone, so there's no account,
/// plan or saved answer. Opened again, it starts over.
struct CompanyLessonScreen: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store
  /// The next lesson takes this one's place, so ✕ leads back to the page from any of them.
  @State private var place: CompanyLessonPlace

  init(place: CompanyLessonPlace) {
    _place = State(initialValue: place)
  }

  var body: some View {
    let lesson = store.lesson(at: place)

    NavigationStack {
      Group {
        switch lesson.state {
        case .loaded(let lesson):
          CompanyLessonPlayer(play: store.play(lesson)) { place = $0 }
            .id(lesson.id)
        case .failed(.notFound), .empty:
          // It left the page, which shows what the company has instead.
          PageLoading().onAppear { router.open(.brand(slug: place.brandSlug)) }
        case .failed:
          BrandPageFailure { await lesson.refresh() }
        case .idle, .loading:
          PageLoading()
        }
      }
      .barName(Text(verbatim: lesson.value?.title ?? ""))
      .closesTask()
    }
    .loads(lesson, refreshable: false)
  }
}

private struct CompanyLessonPlayer: View {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.imageLoader) private var images
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.stacksContent) private var isStacked
  @Environment(\.windowHeight) private var windowHeight
  @Environment(\.windowWidth) private var windowWidth
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store
  @State private var play: CompanyLessonPlay
  @State private var visibleAnswer: String?
  /// Counts what was pressed on a picture, for the tap the hand feels.
  @State private var presses = 0

  let openNext: (CompanyLessonPlace) -> Void

  init(play: CompanyLessonPlay, openNext: @escaping (CompanyLessonPlace) -> Void) {
    _play = State(initialValue: play)
    self.openNext = openNext
  }

  private var lesson: CompanyLesson { play.lesson }

  var body: some View {
    GeometryReader { proxy in
      let space = PaneSpace(proxy)
      // Side by side only at a fold or in a short window: a tall one keeps the picture's line right
      // under it, as main's does.
      let panes = space.panes(
        primaryShare: 0.5, stacked: isStacked,
        window: CGSize(width: windowWidth, height: windowHeight))

      ScrollView(.horizontal) {
        LazyHStack(alignment: .top, spacing: 0) {
          ForEach(0..<play.screenCount, id: \.self) { index in
            CompanyLessonPage(
              play: play, step: play.step(at: index), isInView: index == play.index, panes: panes,
              height: proxy.size.height
            ) {
              presses += 1
              play.goOn()
            }
            .safeAreaPadding(.trailing, panes == nil ? space.lonePageInset : 0)
            .frame(width: proxy.size.width, height: proxy.size.height)
            .accessibilityHidden(index != play.index)
          }
        }
        .scrollTargetLayout()
      }
      .scrollTargetBehavior(.paging)
      .scrollIndicators(.hidden)
      .scrollPosition(
        id: Binding {
          play.index
        } set: {
          if let index = $0 { play.show(index) }
        }, anchor: .center
      )
      .environment(\.lessonScreenHeight, windowHeight)
      .environment(\.lessonPageHeight, proxy.size.height)
      .environment(\.contentLocale, formattingLocale(lesson.course.language))
      .preference(key: PaneSplitKey.self, value: panes != nil)
    }
    .onPreferenceChange(VisibleRightAnswer.self) { visibleAnswer = $0 }
    .taskProgressInBar(
      TaskSegments(
        segments: .parts(lesson.steps.count, current: play.index),
        label: Text("Lesson progress", tableName: "Player"),
        value: Text(Double(play.index) / Double(lesson.steps.count), format: .share()))
    )
    .bottomBar(band: band) { actions }
    .sensoryFeedback(.impact(weight: .light), trigger: presses)
    .sensoryFeedback(.selection, trigger: play.step.flatMap(play.pick(on:))) { _, pick in
      pick != nil
    }
    .onChange(of: play.index) { AccessibilityNotification.ScreenChanged().post() }
    .onChange(of: shown) { _, shown in
      if let shown { announce(shown) }
    }
    .onChange(of: scenePhase) { _, phase in
      if phase != .active { play.leave() }
    }
    .onDisappear { play.leave() }
    .task { await prepareWhatFollows() }
  }

  private var shown: ShownVerdict? {
    guard let step = play.step, let result = play.result(of: step) else { return nil }
    return ShownVerdict(
      step: step, answer: play.pick(on: step).map { .hookGuess(optionId: $0) }, result: result)
  }

  private var band: BarBand? {
    shown.map { shown in
      BarBand(tone: shown.tone, arrives: true) {
        LessonBarVerdict(
          shown: shown, language: lesson.course.language, visibleAnswer: visibleAnswer)
      }
    }
  }

  @ViewBuilder private var actions: some View {
    if case .explanation(let content) = play.step?.content, let action = content.action {
      next.buttonStyle(.outline)
      back
      ProductActionButton(action: action, pressed: play.openedProduct)
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
        .barMainAction()
    } else if play.isAtEnd {
      back
      next
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
        .barMainAction()
    } else {
      back
      goOn
    }
  }

  private var back: some View {
    StepBackButton(label: Text("Previous screen", tableName: "Player")) { play.goBack() }
      .disabled(!play.canGoBack)
  }

  @ViewBuilder private var goOn: some View {
    if play.asksGuess {
      Button {
        play.seeAnswer()
      } label: {
        TaskActionLabel(title: LocalizedStringResource("See answer", table: "Player"))
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
      .barMainAction()
    } else {
      let isRinged = self.isRinged
      // On a ringed screen the picture is what's pressed, so the bar's own way on is quiet.
      Button {
        play.goOn()
      } label: {
        TaskActionLabel(
          title: isRinged
            ? LocalizedStringResource(
              "Next", table: "Player",
              comment:
                "[navigation-action] Advance to the next question, screen, map, or suggestion.")
            : LocalizedStringResource("Continue", table: "Player")
        )
      }
      .buttonStyle(isRinged ? .outline : .mainAction)
      .keyboardShortcut(.defaultAction)
      .shortcut(.next) { play.goOn() }
      .barMainAction()
    }
  }

  private var isRinged: Bool {
    if case .explanation(let content) = play.step?.content { content.ring != nil } else { false }
  }

  @ViewBuilder private var next: some View {
    if let next = lesson.next {
      Button {
        play.leave()
        openNext(next.at)
      } label: {
        Text(
          "Next: \(next.title)", tableName: "Brands",
          comment:
            "The second button at the end of a company's lesson, which opens the one after it. The value is that lesson's title."
        )
      }
    } else {
      Button {
        router.open(.brand(slug: lesson.brand.slug))
      } label: {
        Text(
          "More from \(lesson.brand.name)", tableName: "Brands",
          comment:
            "The second button at the end of a company's last lesson, which goes back to its page. The value is its name."
        )
      }
    }
  }

  private func announce(_ shown: ShownVerdict) {
    var words = AttributedString(
      LessonBarVerdict.announcement(
        shown, language: lesson.course.language, answersOnCanvas: false, comesBack: false))
    words.accessibilitySpeechAnnouncementPriority = .high
    AccessibilityNotification.Announcement(words).post()
  }

  /// This lesson's own pictures, then the next lesson with its first ones, so nothing waits.
  private func prepareWhatFollows() async {
    await load(picturesOf: lesson.steps)
    guard let next = lesson.next, !Task.isCancelled else { return }
    let following = store.lesson(at: next.at)
    await following.prepare()
    await load(picturesOf: following.value?.steps.prefix(2).map(\.self) ?? [])
  }

  private func load(picturesOf steps: [LessonStep]) async {
    guard let images else { return }
    for step in steps {
      for picture in [step.image].compactMap(\.self) + step.optionPictures.values {
        guard !Task.isCancelled else { return }
        if let url = URL(string: picture.url) { _ = await images.image(for: url, token: nil) }
      }
    }
  }
}
