import SwiftUI

/// An answer that can be a pick: an option, a card, an order. Typed and spoken answers aren't, and
/// neither are words placed from a word bank, which learners found tiresome to hear on every word.
protocol PickableAnswer: Equatable {
  var isPick: Bool { get }
}

extension SoundCue {
  static func verdict(isCorrect: Bool) -> Self {
    isCorrect ? .right : .miss
  }
}

extension View {
  /// The sounds of every run that checks answers as they come, as a lesson's: `.select` as the
  /// learner's pick changes, then `verdict`'s sound once as the check lands. Each plays on the change
  /// itself, so a screen drawn again, or opened on an answer already checked, is silent, as is one
  /// read back (`live` false). `soundsEnabled` overrides the learner's Sounds setting.
  func answerSounds<Answer: PickableAnswer>(
    answer: Answer?, verdict: SoundCue?, live: Bool = true, soundsEnabled: Bool? = nil
  ) -> some View {
    modifier(
      AnswerSounds(
        pick: answer?.isPick == true ? answer : nil, verdict: verdict, live: live,
        soundsEnabled: soundsEnabled))
  }

  /// A run whose picks play from where they're made.
  func answerSounds(verdict: SoundCue?, live: Bool = true, soundsEnabled: Bool? = nil)
    -> some View
  {
    answerSounds(answer: NoAnswer?.none, verdict: verdict, live: live, soundsEnabled: soundsEnabled)
  }
}

private struct NoAnswer: PickableAnswer {
  let isPick = false
}

private struct AnswerSounds<Answer: PickableAnswer>: ViewModifier {
  let pick: Answer?
  let verdict: SoundCue?
  let live: Bool
  let soundsEnabled: Bool?

  @Environment(SettingsStore.self) private var settings

  private var silent: Bool {
    !(soundsEnabled ?? settings.preferences.value?.soundsEnabled ?? true)
  }

  func body(content: Content) -> some View {
    content
      // Read as the run opens, so the end's story knows the setting too.
      .loads(soundsEnabled == nil ? [settings.preferences] : [], refreshable: false)
      .onChange(of: pick) { _, pick in
        if live, pick != nil {
          Sounds.shared.play(.select, silent: silent)
        }
      }
      .onChange(of: verdict) { _, verdict in
        if live, let verdict {
          Sounds.shared.play(verdict, silent: silent)
        }
      }
  }
}
