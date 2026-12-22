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
          NoMicrophoneLabel()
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

/// The button that starts or goes on with a set the app doesn't listen to: it plays and the learner
/// joins in.
struct NoMicrophoneLabel: View {
  static let title = LocalizedStringResource(
    "No microphone", table: "ActivitiesPlay",
    comment:
      "Button and switch: the app plays the tune and the learner joins in, and it doesn't listen.")

  var body: some View {
    Label {
      Text(Self.title)
    } icon: {
      Image(systemName: ActionIcon.noMicrophone.rawValue)
    }
  }
}

/// Whose turn it is to sound: the learner's, heard as it comes, or the app's.
private struct PlaySoundState: View {
  let set: PlaySet

  var body: some View {
    let session = set.session

    HStack(spacing: 12) {
      if session.work.isAlong {
        icon("mic.slash")
          .accessibilityLabel(
            Text(
              "Microphone is off", tableName: "ActivitiesPlay",
              comment: "VoiceOver: the app doesn't listen, so it plays and the learner joins in."))
      } else {
        icon(session.isAlong || session.isSounding ? "speaker.wave.2" : "mic")

        if !session.isAlong {
          PlayLevels(set: set)
            .frame(maxWidth: 320)
        }
      }

      Spacer(minLength: 0)
    }
    // As wide as any bar, so it stays at the bar's start and Pause at its end.
    .frame(minWidth: 0, idealWidth: 4000, maxWidth: .infinity)
    .accessibilityHidden(!session.work.isAlong)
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
        set.session.work.isAlong
      } set: {
        if $0 { set.playAlong() } else { set.start() }
      }
    ) {
      NoMicrophoneLabel()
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
