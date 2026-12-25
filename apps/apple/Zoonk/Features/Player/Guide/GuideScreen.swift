import SwiftUI

/// One turn of a practice: what's told, what's drawn, one question and one thing to press.
struct GuideScreen<Ask: View>: View {
  private enum Help {
    case none, nudge, show
  }

  /// Starts again with whatever the learner does.
  private struct Idle: Equatable {
    let turn: String
    let presses: Int
    let typing: String
    let isWaiting: Bool
  }

  @Environment(\.isWideBar) private var isWide
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @AccessibilityFocusState private var isRead: Bool
  @Environment(\.windowHeight) private var windowHeight
  @State private var help = Help.none
  @ScaledMetric(relativeTo: .body) private var em = 16.0

  let play: GuidePlay
  let step: LessonStep
  let content: ActivityStepContent
  /// Something open over the practice, such as Ask, stops the wait for help.
  var isCovered = false
  var isBusy = false
  var note: BarNote?
  let canGoBack: Bool
  let back: () -> Void
  @ViewBuilder let ask: Ask

  /// How long a control stays where the turn asks before it counts: passing over isn't stopping.
  private static var rest: Duration { .milliseconds(450) }
  /// A table finds out that it's wider than the screen, and scrolls, once it's been laid out.
  private static var layoutPass: Duration { .milliseconds(50) }
  /// How long the bar takes to rise to a verdict.
  private static var verdictRise: Duration { .milliseconds(250) }

  /// Large words, or a phone on its side: answers and a verdict in the bar would leave the drawing a
  /// strip, so they scroll with it. In lines of text, as main counts it.
  private var isShort: Bool { !isWide && windowHeight > 0 && windowHeight < 26 * em }
  private var answersInPage: Bool { isWide || isShort }

  private var isNudged: Bool { help != .none }
  private var showsMe: Bool { help == .show && play.isWaiting }

  var body: some View {
    let turn = play.turn
    let drawn = play.progress.scene
    let added = Array(drawn.dropFirst(turn.scene.count))

    ScrollViewReader { scroll in
      ScrollView {
        VStack(alignment: .leading, spacing: 20) {
          words(turn)
          scene(Array(drawn.prefix(turn.scene.count)), later: turn.laterScenes)

          if answersInPage {
            if play.isAnsweredInBar {
              GuideAnswer(play: play, isNudged: isNudged)
            }
            if isShort, play.isJudged {
              verdict(tone: tone, line: play.progress.line)
                .padding(16)
                .panel(fill: tone.tint, border: tone.line)
                .id(GuideLit.verdict)
            }
            if showsMe { showMe }
          }

          // Under the answers, so they hold still when a press adds to the drawing.
          if !added.isEmpty {
            scene(added, later: [])
              .environment(\.holdsRoom, true)
              .id(GuideLit.added)
              // As close as the drawing's own parts, where no answers sit between.
              .padding(.top, answersInPage || (turn.scene.isEmpty && turn.tell == nil) ? 0 : -8)
              .transition(.opacity)
          }
        }
        .taskColumn(alignment: .leading)
      }
      // A turn opens at its top, with a drawing of its own.
      .id(turn.id)
      .onChange(of: play.done.presses.count) {
        Task {
          try? await Task.sleep(for: Self.verdictRise)
          withAnimation(reduceMotion ? nil : .default) {
            if isShort {
              scroll.scrollTo(GuideLit.verdict)
            } else if added.isEmpty {
              showLit(scroll)
            } else {
              scroll.scrollTo(GuideLit.added)
            }
          }
        }
      }
      // With no sentence to read first, what the turn asks about is in sight from the start.
      .task(id: turn.id) {
        guard turn.tell == nil, play.done.presses.isEmpty,
          (try? await Task.sleep(for: Self.layoutPass)) != nil
        else { return }
        showLit(scroll)
      }
    }
    .overlay(alignment: .bottomTrailing) {
      if showsMe, !answersInPage {
        showMe.padding(.horizontal, pageMargin).padding(.bottom, 16)
      }
    }
    .animation(reduceMotion ? nil : .easeOut(duration: 0.2), value: showsMe)
    .bottomBar(note: note, band: band) { bar }
    .lonePage()
    .background(Color(.background).ignoresSafeArea())
    .modifier(GuideSound(play: play, isKeyboard: content.template == "keyboardFretboard"))
    .task(
      id: Idle(
        turn: turn.id, presses: play.done.presses.count, typing: play.typing,
        isWaiting: play.isWaiting && !isCovered)
    ) {
      help = .none
      guard play.isWaiting, !isCovered else { return }
      let wait = play.guide.help
      guard (try? await Task.sleep(for: .milliseconds(wait.nudgeAfterMs))) != nil else { return }
      help = .nudge
      let rest = wait.showAfterMs - wait.nudgeAfterMs
      guard (try? await Task.sleep(for: .milliseconds(rest))) != nil else { return }
      help = .show
    }
    .task(id: play.typing) {
      guard case .set(let rest) = turn.move, play.isWaiting, let value = Double(play.typing),
        rest.right.holds(value), (try? await Task.sleep(for: Self.rest)) != nil
      else { return }
      play.press(play.typing)
    }
    .onChange(of: turn.id) { isRead = true }
  }

  private func showLit(_ scroll: ScrollViewProxy) {
    scroll.scrollTo(GuideLit.id)
    if let share = play.progress.scene.lazy.compactMap(\.litShare).first {
      scroll.scrollTo(GuideLit.block, anchor: UnitPoint(x: 0.5, y: share))
    }
  }

  private func scene(_ blocks: [GuideBlock], later: [[GuideBlock]]) -> some View {
    GuideScene(
      blocks: blocks, later: later, play: play, step: step, content: content,
      taps: play.taps(isNudged: isNudged))
  }

  /// What's told, and what's asked when the drawing itself answers it.
  @ViewBuilder
  private func words(_ turn: GuideTurn) -> some View {
    let asked = play.isAnsweredInBar ? nil : turn.ask

    if turn.tell != nil || asked != nil {
      VStack(alignment: .leading, spacing: 12) {
        if play.index == 0, case .look = turn.move {
          Chip(
            Text("In practice", tableName: "Player", comment: "Introduction to a hands-on task"))
        }
        // With nothing drawn, the words are the whole screen, so they're as large as a drawing's own.
        if let tell = turn.tell {
          if turn.scene.isEmpty, case .look = turn.move {
            LessonRichText(tell).typeStyle(.spokenSentence.weight(.medium))
          } else {
            LessonTextBlocks(tell).typeStyle(.lessonText)
          }
        }
        if let asked { QuestionTitle(text: asked) }
      }
      .frame(maxWidth: .infinity, alignment: .topLeading)
      .accessibilityElement(children: .contain)
      .accessibilityFocused($isRead)
    }
  }

  private var tone: VerdictTone {
    GuidePlay.verdict(play.progress, shown: play.done.shown).tone
  }

  private var band: BarBand? {
    guard play.isJudged, !isShort else { return nil }
    return BarBand(tone: tone, arrives: !play.isPast) {
      verdict(tone: tone, line: play.progress.line)
    }
  }

  /// Whether what the app answered has to be named: its answer left the bar, or it was one to type.
  /// Code shows in the line it went into.
  private var namesGiven: Bool {
    guard play.done.shown, play.given?.isCode == false else { return false }
    return if case .type = play.turn.move { true } else { !answersInPage }
  }

  private func verdict(tone: VerdictTone, line: String?) -> some View {
    VerdictBar(tone: tone) {
      VerdictBarHeader(Text(GuidePlay.verdict(play.progress, shown: play.done.shown).title))
      if namesGiven, let given = play.given {
        VerdictBarReason { LessonRichText(given.text).typeWeight(.semibold) }
      }
      if let line {
        VerdictBarReason { LessonRichText(line) }
      }
    }
  }

  private var showMe: some View {
    Button(action: play.showMe) {
      Text(
        "Show me", tableName: "Player",
        comment:
          "Button that appears when the learner is stuck in a lesson's practice: the app does this step for them."
      )
    }
    .buttonStyle(.outline)
    .controlSize(.large)
    .background(Color(.background), in: .rect(cornerRadius: Radius.lg, style: .continuous))
    .transition(.opacity)
  }

  /// On a phone the answers sit in the bar, and what comes next takes their place.
  @ViewBuilder
  private var bar: some View {
    if play.isWaiting, !isWide {
      if play.isAnsweredInBar, !isShort {
        GuideAnswer(play: play, isNudged: isNudged)
          // As wide as any bar.
          .frame(minWidth: 0, idealWidth: 4000, maxWidth: .infinity)
          .barMainAction()
      }
    } else {
      StepBackButton(label: Text("Previous screen", tableName: "Player"), action: back)
        .disabled(!canGoBack || isBusy)
      forward
      ask
    }
  }

  private var forward: some View {
    let press: GuideMove.Look.Press =
      if case .look(let look) = play.turn.move, !play.progress.isDone, !play.isPast {
        look.press
      } else { .continue }

    return BusyButton(isBusy: isBusy) {
      if press == .continue { play.next() } else { play.press(press.rawValue) }
    } label: {
      switch press {
      case .continue:
        TaskActionLabel(title: LocalizedStringResource("Continue", table: "Player"))
      case .listen:
        action(
          LocalizedStringResource(
            "Listen", table: "Player",
            comment: "Button in a lesson's practice: plays the sound the screen is about."),
          "speaker.wave.2")
      case .run:
        action(
          LocalizedStringResource(
            "Run", table: "Player",
            comment: "Button in a lesson's practice: runs the program on the screen."), "play")
      }
    }
    .disabled(press == .continue && play.isWaiting)
    .keyboardShortcut(.defaultAction)
    .shortcut(.next, isEnabled: press == .continue && !play.isWaiting && !isBusy) { play.next() }
    .buttonStyle(.mainAction)
    .barMainAction()
  }

  private func action(_ title: LocalizedStringResource, _ symbol: String) -> some View {
    Label {
      TaskActionLabel(title: title)
    } icon: {
      Image(systemName: symbol).accessibilityHidden(true)
    }
  }
}

/// What a press lit in the drawing, kept in sight over the bar, which grows with the verdict.
enum GuideLit {
  static let id = "guide-lit"
  static let added = "guide-added"
  static let block = "guide-lit-block"
  static let verdict = "guide-verdict"
}

extension EnvironmentValues {
  /// A drawing nothing in it is scrolled to: a copy that only holds its room, or one that's scrolled
  /// to whole.
  @Entry var holdsRoom = false
}

private struct Lit: ViewModifier {
  @Environment(\.holdsRoom) private var holdsRoom
  let isLit: Bool
  let id: String

  func body(content: Content) -> some View {
    if isLit, !holdsRoom { content.id(id) } else { content }
  }
}

extension View {
  func guideLit(_ isLit: Bool, as id: String = GuideLit.id) -> some View {
    modifier(Lit(isLit: isLit, id: id))
  }
}

/// Each press on a keyboard's turn sounds the keys that are down now, the same way Listen does.
private struct GuideSound: ViewModifier {
  private struct Heard: Equatable {
    let turn: String
    let presses: Int
  }

  let play: GuidePlay
  let isKeyboard: Bool

  func body(content: Content) -> some View {
    if isKeyboard {
      KeyboardSound(play: play, content: content)
    } else {
      content
    }
  }

  private struct KeyboardSound: View {
    @State private var audio = MusicAudio()
    let play: GuidePlay
    let content: Content

    private var pressed: [Int] {
      for case .tool(let tool) in play.progress.scene {
        return tool.work["pressed"].flatMap {
          try? JSONDecoder().decode([Int].self, from: Data($0.utf8))
        } ?? []
      }
      return []
    }

    var body: some View {
      content
        .onChange(of: Heard(turn: play.turn.id, presses: play.done.presses.count)) { before, now in
          guard before.turn == now.turn, now.presses > before.presses else { return }
          audio.stop()
          audio.play(
            MusicSound.together(
              pressed.map { KeyboardFretboard.keyboardFrom + $0 }, gap: KeyboardFretboard.chordGap),
            on: .piano)
        }
        .onDisappear { audio.close() }
    }
  }
}
