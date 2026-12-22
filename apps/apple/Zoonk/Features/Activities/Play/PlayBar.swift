import SwiftUI

extension View {
  /// While the learner plays, the bar shows that they're heard. It asks for a press only once the
  /// set is paused.
  func playBar(_ set: PlaySet) -> some View {
    bottomBar {
      PlayBarActions(set: set)
    }
  }
}

extension BarNote {
  /// Why the device is about to ask for the microphone, until a set has listened here.
  static var microphone: BarNote {
    BarNote {
      Label {
        Text(
          "Zoonk listens on this device. Nothing is recorded.", tableName: "ActivitiesPlay",
          comment: "Before the first set, over the button that opens the microphone.")
      } icon: {
        Image(systemName: "mic")
      }
      .foregroundStyle(.mutedForeground)
    }
  }
}

private struct PlayBarActions: View {
  let set: PlaySet

  var body: some View {
    let session = set.session

    if session.stage == .paused || session.stage == .idle {
      if !session.work.isAlong {
        Button {
          set.playAlong()
        } label: {
          Text(PlayWords(set.score).playAlong)
        }
        .buttonStyle(.outline)
        .disabled(set.isOpening)
      }

      BusyButton(isBusy: set.isOpening) {
        set.start(along: session.work.isAlong)
      } label: {
        TaskActionLabel(title: LocalizedStringResource("Continue", table: "Player"))
      }
      .keyboardShortcut(.defaultAction)
      .buttonStyle(.mainAction)
      .barMainAction()
    } else {
      HStack(spacing: 12) {
        PlaySoundState(set: set)

        if session.stage == .tuning {
          Button {
            set.skipTuning()
          } label: {
            Text(
              "Skip", tableName: "ActivitiesPlay",
              comment: "Leaves the tuner and starts playing, with strings left untuned.")
          }
          .buttonStyle(.outline)
        }

        Button {
          set.pause()
        } label: {
          Label {
            Text("Pause", tableName: "Player")
          } icon: {
            Image(systemName: "pause")
          }
          .labelStyle(.iconOnly)
        }
        .buttonStyle(.outline.icon)
      }
      .buttonSizing(.fitted)
      .barMainAction()
    }
  }
}

/// Whose turn it is to sound: the learner's, heard as it comes, or the app's.
private struct PlaySoundState: View {
  let set: PlaySet

  var body: some View {
    let session = set.session

    HStack(spacing: 12) {
      if session.isAlong, set.problem != nil {
        icon("mic.slash")
          .foregroundStyle(.mutedForeground)
        Text(
          "Microphone is off", tableName: "ActivitiesPlay",
          comment: "The app wasn't allowed to listen, so it plays and the learner joins in."
        )
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
      } else {
        icon(session.isAlong || session.isSounding ? "speaker.wave.2" : "mic")

        if !session.isAlong {
          PlayLevels(set: set)
        }
      }

      Spacer(minLength: 0)
    }
    .frame(minWidth: 0, idealWidth: 320, maxWidth: .infinity)
    .accessibilityHidden(!(session.isAlong && set.problem != nil))
  }

  private func icon(_ name: String) -> some View {
    Image(systemName: name)
      .typeStyle(.section)
      .frame(width: 28)
  }
}

private struct PlayLevels: View {
  let set: PlaySet

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    let isQuiet = (set.levels.last ?? 0) < 0.1

    LevelBars(
      levels: reduceMotion || set.session.isSounding ? [] : set.levels,
      color: set.session.isSounding ? .border : Color(.foreground)
    )
    .frame(height: 28)
    .opacity(reduceMotion && isQuiet ? 0.4 : 1)
  }
}

/// What a set calls playing: a singer sings.
struct PlayWords {
  static let again = LocalizedStringResource(
    "playAgain", defaultValue: "Again", table: "ActivitiesPlay",
    comment: "[replay] Button after playing a set of tunes: plays the whole set once more.")

  private let isSung: Bool

  init(_ score: PlayScore) {
    isSung = score.instrument.drawing == .height
  }

  var playAlong: LocalizedStringResource {
    isSung
      ? LocalizedStringResource(
        "Sing along", table: "ActivitiesPlay",
        comment: "The app plays the tune and the learner sings with it; nothing is listened to.")
      : LocalizedStringResource(
        "Play along", table: "ActivitiesPlay",
        comment: "The app plays the tune and the learner plays with it; nothing is listened to.")
  }

  /// Over the set's notes once it's done.
  func done(listened: Bool) -> LocalizedStringResource {
    switch (isSung, listened) {
    case (true, true):
      LocalizedStringResource(
        "What you sang", table: "ActivitiesPlay", comment: "Over the notes the learner just sang.")
    case (true, false):
      LocalizedStringResource(
        "You sang along", table: "ActivitiesPlay",
        comment: "Over the notes of a set the app played while the learner sang with it.")
    case (false, true):
      LocalizedStringResource(
        "What you played", table: "ActivitiesPlay",
        comment: "Over the notes the learner just played on their instrument.")
    case (false, false):
      LocalizedStringResource(
        "You played along", table: "ActivitiesPlay",
        comment: "Over the notes of a set the app played while the learner joined in.")
    }
  }
}

/// What a set adds to its screen's "…".
struct PlayMenuItems: View {
  @Environment(SettingsStore.self) private var settings: SettingsStore?
  let set: PlaySet

  var body: some View {
    Toggle(
      isOn: Binding {
        set.session.isAlong
      } set: {
        if $0 { set.playAlong() } else { set.start() }
      }
    ) {
      Label {
        Text(PlayWords(set.score).playAlong)
      } icon: {
        Image(systemName: "mic.slash")
      }
    }

    if set.hasStrings {
      Toggle(
        isOn: Binding {
          settings?.preferences.value?.leftHanded ?? false
        } set: { next in
          Task { await settings?.updatePreferences(.leftHanded(next)) }
        }
      ) {
        Label {
          Text(
            "Left-handed", tableName: "ActivitiesPlay",
            comment: "Draws the guitar's neck mirrored, for someone who holds it the other way.")
        } icon: {
          Image(systemName: "arrow.left.and.right.righttriangle.left.righttriangle.right")
        }
      }
    }

    if set.canTune {
      Button {
        set.tuneAgain()
      } label: {
        Label {
          Text(
            "Tune", tableName: "ActivitiesPlay",
            comment: "Opens the tuner, to tune the instrument's strings.")
        } icon: {
          Image(systemName: "tuningfork")
        }
      }
    }
  }
}

/// The set playing on the screen, for its toolbar's menu and title.
struct PlayingSetKey: PreferenceKey {
  struct Playing: Equatable {
    let set: PlaySet
    static func == (lhs: Self, rhs: Self) -> Bool { lhs.set === rhs.set }
  }

  static var defaultValue: Playing? { nil }

  static func reduce(value: inout Playing?, nextValue: () -> Playing?) {
    value = value ?? nextValue()
  }
}

/// A set's screen: its stage, its bar, and letting go of the microphone and the speaker as the
/// screen leaves or hides.
struct PlaySetScreen: View {
  let set: PlaySet

  var body: some View {
    PlayStage(set: set)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .playBar(set)
      .preference(key: PlayingSetKey.self, value: .init(set: set))
      // Two fingers, two taps: VoiceOver's own way to stop and go on.
      .accessibilityAction(.magicTap) {
        if set.session.stage.isRunning {
          set.pause()
        } else {
          set.start(along: set.session.work.isAlong)
        }
      }
  }
}

/// The phone standing on the table, showing what it will ask for first, and the sound reaching it.
struct PlayBridgePicture: View {
  let score: PlayScore

  var body: some View {
    let first = score.parts.first?.steps.first { !$0.isRest }

    HStack(alignment: .bottom, spacing: 16) {
      waves
        .padding(.bottom, 80)

      VStack(spacing: 16) {
        if let first, let position = first.position {
          PlayStepName(name: first.name, size: CGSize(width: 130, height: 56))
          InstrumentPosition(drawing: score.instrument.drawing, position: position)
            .frame(height: isTall ? 176 : nil)
            .fixedSize(horizontal: false, vertical: !isTall)
        }
      }
      .padding(18)
      .frame(width: 176, height: 288)
      .background(
        Color(.background), in: .rect(cornerRadius: 30, style: .continuous)
      )
      .overlay {
        RoundedRectangle(cornerRadius: 30, style: .continuous)
          .strokeBorder(Color(.foreground), lineWidth: 6)
      }
    }
    .frame(maxWidth: 448)
    .padding(.bottom, 4)
    .overlay(alignment: .bottom) {
      Rectangle().fill(.border).frame(height: 4)
    }
    .frame(maxWidth: .infinity)
    .padding(.top, 16)
    .accessibilityHidden(true)
  }

  private var isTall: Bool {
    if case .holes = score.instrument.drawing { true } else { false }
  }

  private var waves: some View {
    Canvas { context, _ in
      for (x, radius) in [(8.0, 14.0), (24, 30), (40, 46)] {
        var wave = Path()
        wave.addArc(
          center: CGPoint(x: x - radius * 0.6, y: 64), radius: radius, startAngle: .degrees(-48),
          endAngle: .degrees(48), clockwise: false)
        context.stroke(
          wave, with: .color(Color(.foreground).opacity(0.25)),
          style: StrokeStyle(lineWidth: 6, lineCap: .round))
      }
    }
    .frame(width: 72, height: 128)
  }
}
