import SwiftUI

/// What a tool puts in the lesson's bottom bar while the learner works on it: its own action where
/// Check would be (Run, Play it), the sound its question is about beside it, and what came out of
/// the last try. The screen has one main action at a time, so while a tool has one it's the bar's.
@MainActor
@Observable
final class ToolInBar {
  struct Action: Equatable {
    let title: LocalizedStringResource
    /// Pressing it makes something happen on the screen, to be watched or heard.
    var plays = false
    var isBusy = false
    var isDisabled = false
  }

  /// What came out of a press or a try. One that didn't work is never a mistake: the tool still
  /// holds it, and the learner goes on from there.
  struct Said: Equatable {
    var tone = VerdictTone.almost
    /// What it was, in the tool's own word. "Not quite" without one.
    var word: String?
    var line: AttributedString?
    /// The lesson's own words in place of `line`, with its new names and code.
    var told: String?
    /// Counts the tries, so another one that says the same is heard again.
    var attempt = 0

    init(tone: VerdictTone = .almost, word: String? = nil, line: AttributedString?) {
      self.tone = tone
      self.word = word
      self.line = line
    }

    init(tone: VerdictTone = .almost, word: String? = nil, text: String?) {
      self.init(tone: tone, word: word, line: text.map { LessonRichText.typeset($0).text })
    }

    @MainActor var spoken: String {
      [
        word ?? String(localized: LessonVerdict.notQuite.title),
        told.map { LessonRichText.spoken($0) } ?? line.map { String($0.characters) },
      ]
      .compactMap(\.self).joinedSentences()
    }
  }

  private(set) var action: Action?
  private(set) var said: Said?
  private(set) var hasSound = false
  private(set) var canReplay = false
  @ObservationIgnored private var press: () -> Void = {}
  @ObservationIgnored private var listen: () -> Void = {}
  @ObservationIgnored private var replay: () -> Void = {}
  @ObservationIgnored private var actionOwner: UUID?
  @ObservationIgnored private var soundOwner: UUID?
  @ObservationIgnored private var saidOwner: UUID?

  func pressed() { press() }
  func listened() { listen() }
  func replayed() { replay() }

  fileprivate func offer(_ action: Action?, from owner: UUID, press: @escaping () -> Void) {
    if action != nil {
      actionOwner = owner
      self.press = press
    } else if actionOwner != owner {
      return
    }
    if self.action != action { self.action = action }
  }

  fileprivate func offerSound(_ isOffered: Bool, from owner: UUID, listen: @escaping () -> Void) {
    if isOffered {
      soundOwner = owner
      self.listen = listen
    } else if soundOwner != owner {
      return
    }
    if hasSound != isOffered { hasSound = isOffered }
  }

  fileprivate func say(_ said: Said?, from owner: UUID, replay: (() -> Void)?) {
    if said != nil {
      saidOwner = owner
      self.replay = replay ?? {}
    } else if saidOwner != owner {
      return
    }
    if self.said != said { self.said = said }
    if canReplay != (said != nil && replay != nil) { canReplay = said != nil && replay != nil }
  }
}

extension View {
  /// The tool's action in the bar while `action` isn't nil.
  func toolAction(_ action: ToolInBar.Action?, press: @escaping () -> Void) -> some View {
    modifier(ToolActionInBar(action: action, press: press))
  }

  /// The sound the screen asks about, beside the main action.
  func toolSound(_ isOffered: Bool, listen: @escaping () -> Void) -> some View {
    modifier(ToolSoundInBar(isOffered: isOffered, listen: listen))
  }

  /// What came out, up from the bar. `replay` is left out where nothing moved or sounded.
  func toolSaid(_ said: ToolInBar.Said?, replay: (() -> Void)? = nil) -> some View {
    modifier(ToolSaidInBar(said: said, replay: replay))
  }
}

extension View {
  /// A tool doing its thing by itself, to be watched or heard: its press, then what came of it, in
  /// the lesson's words where the screen is the lesson's own.
  func toolShown(
    _ context: ActivityCanvasContext, action: ToolInBar.Action?, isOver: Bool,
    said: ToolInBar.Said? = nil, press: @escaping () -> Void
  ) -> some View {
    let isOver = isOver || (context.shown?.isDone == true && action?.isBusy != true)
    let told = context.shown.map { shown in
      var said = ToolInBar.Said(tone: .neutral, word: shown.word, line: nil)
      said.told = shown.line
      return said
    }

    return toolAction(context.preview && !isOver ? action : nil, press: press)
      .toolSaid(context.preview && isOver ? told ?? said : nil, replay: press)
      .onChange(of: context.preview && isOver, initial: true) { _, isOver in
        if isOver { context.shown?.onDone() }
      }
  }
}

/// The bar draws its buttons away from the canvas, so a press goes through here to what the canvas
/// would do now, not when it first offered it.
@MainActor
private final class LatestPress {
  private(set) var run: () -> Void = {}

  func keep(_ press: @escaping () -> Void) { run = press }
}

private struct ToolActionInBar: ViewModifier {
  @Environment(ToolInBar.self) private var bar: ToolInBar?
  @State private var owner = UUID()
  @State private var latest = LatestPress()

  let action: ToolInBar.Action?
  let press: () -> Void

  func body(content: Content) -> some View {
    let _ = latest.keep(press)

    content
      .onChange(of: action, initial: true) { _, action in
        bar?.offer(action, from: owner) { [latest] in latest.run() }
      }
      .onDisappear { bar?.offer(nil, from: owner, press: {}) }
  }
}

private struct ToolSoundInBar: ViewModifier {
  @Environment(ToolInBar.self) private var bar: ToolInBar?
  @State private var owner = UUID()
  @State private var latest = LatestPress()

  let isOffered: Bool
  let listen: () -> Void

  func body(content: Content) -> some View {
    let _ = latest.keep(listen)

    content
      .onChange(of: isOffered, initial: true) { _, isOffered in
        bar?.offerSound(isOffered, from: owner) { [latest] in latest.run() }
      }
      .onDisappear { bar?.offerSound(false, from: owner, listen: {}) }
  }
}

private struct ToolSaidInBar: ViewModifier {
  @Environment(ToolInBar.self) private var bar: ToolInBar?
  @State private var owner = UUID()
  @State private var latest = LatestPress()

  let said: ToolInBar.Said?
  let replay: (() -> Void)?

  func body(content: Content) -> some View {
    let _ = latest.keep(replay ?? {})

    content
      .onChange(of: said, initial: true) { _, said in
        bar?.say(said, from: owner, replay: replay == nil ? nil : { [latest] in latest.run() })
      }
      .onDisappear { bar?.say(nil, from: owner, replay: nil) }
  }
}

/// What came out of a try, in the verdict's place over the bar.
struct ToolResult: View {
  let said: ToolInBar.Said
  var replay: (@MainActor () -> Void)?

  var body: some View {
    VerdictBar(tone: said.tone) {
      VerdictBarHeader(title) {
        EmptyView()
      } action: {
        if let replay {
          SeeAgainButton(action: replay)
        }
      }

      if let told = said.told {
        VerdictBarReason { LessonTextBlocks(told) }
          .environment(\.highlightsLessonTerms, true)
      } else if let line = said.line {
        VerdictBarReason { Text(line) }
      }
    }
  }

  private var title: Text {
    said.word.map { Text(verbatim: $0.labelCased()) } ?? Text(LessonVerdict.notQuite.title)
  }
}

/// The replay icon beside what came out: what moved or sounded, once more.
struct SeeAgainButton: View {
  var isRunning = false
  let action: @MainActor () -> Void

  var body: some View {
    Button(action: action) {
      Image(systemName: "arrow.counterclockwise")
        .typeStyle(.reading.weight(.medium).symbol())
        .foregroundStyle(Color(.foreground))
        .contentShape(MinimumHitArea())
    }
    .buttonStyle(.plain)
    .disabled(isRunning)
    .opacity(isRunning ? 0.4 : 1)
    .accessibilityLabel(
      Text(
        "See it again", tableName: "Player",
        comment:
          "VoiceOver name of the replay icon beside what came out of a lesson's drawing: it moves once more, slower."
      ))
  }
}
