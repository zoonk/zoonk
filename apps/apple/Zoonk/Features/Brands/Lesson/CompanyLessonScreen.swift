import SwiftUI

struct CompanyLessonScreen: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store
  @Environment(\.isToolbarVertical) private var isToolbarVertical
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
          // It left: its address opens its course, or what the company has instead.
          PageLoading().onAppear {
            router.open(.companyCourse(slug: place.courseSlug, brandSlug: place.brandSlug))
          }
        case .failed:
          BrandPageFailure { await lesson.refresh() }
        case .idle, .loading:
          PageLoading()
        }
      }
      .background(Color(.background).ignoresSafeArea())
      .navigationTitle(Text(verbatim: lesson.value?.title ?? ""))
      .toolbarTitleDisplayMode(.inline)
      .toolbar(removing: isToolbarVertical ? .title : nil)
      .closesTask()
    }
    .loads(lesson, refreshable: false)
  }
}

private struct CompanyLessonPlayer: View {
  /// VoiceOver reads the button it's on again this long after its words change, over anything else.
  private static let buttonRead = Duration.seconds(1)

  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.accessibilityVoiceOverEnabled) private var isVoiceOverOn
  @Environment(\.activityRenderers) private var renderers
  @Environment(\.imageLoader) private var images
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.stacksContent) private var isStacked
  @Environment(\.windowHeight) private var windowHeight
  @Environment(\.windowWidth) private var windowWidth
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store
  @State private var play: CompanyLessonPlay
  @State private var visibleAnswer: String?
  @State private var heard: Int?
  @State private var presses = 0
  /// What the end has where Continue was leaves the lesson.
  @State private var endedAt: ContinuousClock.Instant?
  @State private var barHeight: CGFloat = 0
  @State private var isExplaining = false
  @State private var readsWhole = false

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
      let window = CGSize(width: windowWidth, height: windowHeight)
      let panes = space.panes(primaryShare: 0.5, stacked: isStacked, window: window)
      // Code keeps the room its lines need, and its words a phone's.
      let beside = space.panes(
        primaryShare: max(2.0 / 7, PaneSpace.minimumPane / max(space.width, 1)), stacked: isStacked,
        window: window, reading: .page)

      if let panes {
        // The bar stands under the words, so the picture has the window's height.
        screens(in: proxy, height: proxy.size.height, panes: panes, beside: nil)
          .overlay(alignment: .trailing) {
            Color.clear
              .bottomBar(band: band) { actions }
              .paneSplit(true)
              .safeAreaPadding(.leading, panes.gap)
              .frame(width: proxy.size.width - panes.primary)
          }
      } else {
        GeometryReader { room in
          screens(
            in: proxy, height: room.size.height, panes: nil, beside: beside,
            lonePageInset: space.lonePageInset)
        }
        .bottomBar(band: band) { actions }
      }
    }
    .onPreferenceChange(BarHeightKey.self) { barHeight = $0 }
    .onPreferenceChange(VisibleRightAnswer.self) { visibleAnswer = $0 }
    .taskProgressInBar(
      TaskSegments(
        segments: .parts(lesson.steps.count, current: play.index),
        label: Text("Lesson progress", tableName: "Player"),
        value: Text(Double(play.index) / Double(lesson.steps.count), format: .share())),
      isShown: play.step != nil
    )
    .sensoryFeedback(.impact(weight: .light), trigger: presses)
    .sensoryFeedback(.selection, trigger: play.step.flatMap(play.pick(on:))) { _, pick in
      pick != nil
    }
    .presentsSheet(isPresented: $isExplaining) { explanation }
    .taskAction {
      Button {
        readsWhole = true
      } label: {
        WholeLessonLabel()
      }
    }
    .presentsSheet(isPresented: $readsWhole) {
      CompanyLessonWhole(lesson: lesson) { readsWhole = false }
    }
    .playsVideos(about: lesson.title, from: lesson.brand.videoSite)
    .onChange(of: shown) { _, shown in
      if let shown { announce(shown) }
    }
    .onChange(of: play.isAtEnd) { _, isAtEnd in endedAt = isAtEnd ? .now : nil }
    .onChange(of: scenePhase) { _, phase in
      if phase != .active { play.leave() }
    }
    .onDisappear { play.leave() }
    .task(id: play.index) { await prepareWhatFollows() }
    .task(id: play.index) { await sayScreen() }
    .keepsOpenedFolds()
  }

  /// Its screens in a row, as wide as the window, so one never shows beside another.
  private func screens(
    in window: GeometryProxy, height: CGFloat, panes: PaneSpace.Panes?, beside: PaneSpace.Panes?,
    lonePageInset: CGFloat = 0
  ) -> some View {
    let sides = window.safeAreaInsets

    return ScrollView(.horizontal) {
      LazyHStack(alignment: .top, spacing: 0) {
        ForEach(0..<play.screenCount, id: \.self) { index in
          CompanyLessonPage(
            play: play, step: play.step(at: index), isInView: index == play.index, panes: panes,
            beside: beside, height: height, barHeight: panes == nil ? 0 : barHeight,
            press: {
              presses += 1
              play.goOn()
            }, openLesson: open, readWhole: { readsWhole = true }
          )
          .padding(.trailing, lonePageInset)
          .frame(width: window.size.width, height: height)
          .padding(.leading, sides.leading)
          .padding(.trailing, sides.trailing)
          .accessibilityHidden(index != play.index)
        }
      }
      .scrollTargetLayout()
    }
    // A lesson someone left opens further on, before its pages are laid out for the position to find.
    .defaultScrollAnchor(
      UnitPoint(x: Double(play.index) / Double(max(play.screenCount - 1, 1)), y: 0),
      for: .initialOffset
    )
    .scrollTargetBehavior(.paging)
    .scrollIndicators(.hidden)
    // Nothing goes under the bars, and the one at the bottom draws its own line when there's more.
    .scrollEdgeEffectHidden()
    .scrollPosition(
      id: Binding {
        play.index
      } set: {
        if let index = $0 { play.show(index) }
      }, anchor: .center
    )
    .ignoresSafeArea(.container, edges: .horizontal)
    .environment(\.lessonScreenHeight, windowHeight)
    .environment(\.lessonPageHeight, height)
    .environment(\.contentLocale, formattingLocale(lesson.course.language))
    .preference(key: PaneSplitKey.self, value: panes != nil)
  }

  private var shown: ShownVerdict? {
    guard let step = play.step, let result = play.result(of: step) else { return nil }
    return ShownVerdict(step: step, answer: play.answer(on: step), result: result)
  }

  private var band: BarBand? {
    shown.map { shown in
      BarBand(tone: shown.tone, arrives: true) {
        LessonBarVerdict(
          shown: shown, language: lesson.course.language,
          visibleAnswer: visibleAnswer ?? pictureAnswer(shown),
          explain: explains(shown) ? { isExplaining = true } : nil)
      }
    }
  }

  private func explains(_ shown: ShownVerdict) -> Bool {
    shown.explains(
      language: lesson.course.language, answersOnCanvas: false,
      boardMisses: LessonExplainView.boardSays(
        shown, renderers: renderers, work: play.work(on: shown.step)),
      hasRecap: false, canExplainAnswer: false)
  }

  private func closeExplanation() { isExplaining = false }

  @ViewBuilder private var explanation: some View {
    if let shown {
      VerdictExplainSheet(close: closeExplanation) {
        LessonExplainView(shown: shown, store: nil, recap: nil)
          .environment(play.work(on: shown.step))
      } bar: {
        StepBackButton(
          label: Text("Previous screen", tableName: "Player"), action: closeExplanation)
        Button {
          closeExplanation()
          play.goOn()
        } label: {
          TaskActionLabel(title: LocalizedStringResource("Continue", table: "Player"))
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
        .barMainAction()
      }
    }
  }

  /// The right picture has its name on it.
  private func pictureAnswer(_ shown: ShownVerdict) -> String? {
    guard case .hook(let hook) = shown.step.content else { return nil }
    return hook.options?.first { $0.isCorrect && $0.picture != nil }?.text
  }

  @ViewBuilder private var actions: some View {
    back
    if !play.isAtEnd {
      goOn
    } else if let action = play.closingAction, !leadsOn {
      next(isMain: false).buttonStyle(.outline)
      ProductActionButton(action: action, arrivedAt: endedAt, pressed: play.openedProduct)
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
        .barMainAction()
    } else {
      if let action = play.closingAction {
        ProductActionButton(action: action, isMain: false, pressed: play.openedProduct)
          .buttonStyle(.outline)
      }
      next(isMain: true)
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
        .barMainAction()
    }
  }

  /// A course goes on before it leads anywhere else.
  private var leadsOn: Bool { lesson.course.isCourse && lesson.next != nil }

  private var back: some View {
    StepBackButton(label: Text("Previous screen", tableName: "Player")) { play.goBack() }
      .disabled(!play.canGoBack)
  }

  @ViewBuilder private var goOn: some View {
    if play.asks {
      Button {
        play.check()
      } label: {
        TaskActionLabel(
          title: play.step.map(play.sorts(on:)) == true
            ? LocalizedStringResource("Check", table: "Player")
            : LocalizedStringResource("See answer", table: "Player"))
      }
      .disabled(!play.canCheck)
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
      .barMainAction()
    } else {
      Button {
        play.goOn()
      } label: {
        TaskActionLabel(title: LocalizedStringResource("Continue", table: "Player"))
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
      .shortcut(.next) { play.goOn() }
      .barMainAction()
    }
  }

  private func next(isMain: Bool) -> some View {
    Button {
      guard !SecondTap.cameUnseen(at: endedAt) else { return }
      if let next = lesson.next {
        play.leave()
        openNext(next.at)
      } else {
        router.open(.brand(slug: lesson.brand.slug))
      }
    } label: {
      if isMain { TaskActionLabel(nextWords) } else { nextWords }
    }
  }

  private var nextWords: Text {
    if let next = lesson.next {
      Text(
        "Next: \(next.title)", tableName: "Brands",
        comment:
          "The button at the end of a company's lesson, which opens the one after it. The value is that lesson's title."
      )
    } else {
      Text(
        "More from \(lesson.brand.name)", tableName: "Brands",
        comment:
          "The second button at the end of a company's last lesson, which goes back to its page. The value is its name."
      )
    }
  }

  private func open(_ other: CompanyCourse.Lesson) {
    if other.id == lesson.id {
      play.show(0)
    } else {
      play.leave()
      openNext(
        CompanyLessonPlace(
          brandSlug: lesson.brand.slug, courseSlug: lesson.course.slug, lessonSlug: other.slug))
    }
  }

  /// Continue keeps the focus, so VoiceOver hears what each new screen says from here. The one a
  /// lesson opens on is read as the lesson opens.
  private func sayScreen() async {
    let isNew = heard != nil && heard != play.index
    heard = play.index
    guard isNew, isVoiceOverOn else { return }
    // Cuts short the screen they left. VoiceOver names a lone space, and says nothing for two.
    AccessibilityNotification.Announcement("  ").post()
    guard (try? await Task.sleep(for: Self.buttonRead)) != nil else { return }

    var words: AttributedString
    if let step = play.step {
      words = AttributedString(step.saidFirst)
      words.languageIdentifier = lesson.course.language
    } else {
      words = AttributedString(
        String(
          localized: "Finished", table: "Brands",
          comment: "Read by screen readers for the check on a lesson finished on this device."))
    }
    // One of high priority can't be cut short by the next screen's.
    words.accessibilitySpeechAnnouncementPriority = .low
    AccessibilityNotification.Announcement(words).post()
  }

  private func announce(_ shown: ShownVerdict) {
    var words = AttributedString(
      LessonBarVerdict.announcement(
        shown, language: lesson.course.language, answersOnCanvas: false, comesBack: false))
    words.accessibilitySpeechAnnouncementPriority = .high
    AccessibilityNotification.Announcement(words).post()
  }

  /// The next two screens' pictures, and near the end the next lesson with its own first ones, so
  /// nothing waits. All of them at once would push each other out of the cache.
  private func prepareWhatFollows() async {
    await load(picturesOf: lesson.steps.dropFirst(play.index).prefix(3).map(\.self))
    guard play.index >= lesson.steps.count - 2, let next = lesson.next, !Task.isCancelled else {
      return
    }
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
