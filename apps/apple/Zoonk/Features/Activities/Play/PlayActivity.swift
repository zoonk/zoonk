import SwiftUI

extension ActivityRenderer {
  /// A lesson's set has a screen of its own (`PlayPractice`); this is the "new thing" explained
  /// before it.
  static let play = ActivityRenderer(template: PlayFields.template, answersOnCanvas: true) {
    (context, _: PlayFields) in
    if let score = context.score {
      PlayExplore(score: score)
    }
  }
}

/// The lesson's new note or chord, on the instrument, before the set asks for it.
private struct PlayExplore: View {
  private static let length = 1.6

  @ActivityState("playPicked") private var picked = 0
  @State private var sound: InstrumentSound
  @ScaledMetric(relativeTo: .title3) private var chip = 56.0

  private let score: PlayScore
  private let steps: [PlayStep]

  init(score: PlayScore) {
    self.score = score
    steps = score.parts.flatMap(\.steps).reduce(into: []) { steps, step in
      if !step.isRest, !steps.contains(where: { $0.sound == step.sound }) { steps.append(step) }
    }
    _sound = State(initialValue: InstrumentSound(score.instrument))
  }

  var body: some View {
    MusicCanvas(audio: sound.audio) {
      if steps.indices.contains(picked), let position = steps[picked].position {
        HStack(spacing: 12) {
          Text(withSigns: steps[picked].name)
            .typeStyle(.momentReadout)
            .accessibilityLabel(steps[picked].spokenName)
            .accessibilityValue(steps[picked].spokenPosition(on: score.instrument.drawing))
          Spacer(minLength: 0)
          Button {
            hear(picked)
          } label: {
            Label {
              Text(
                "Hear it", tableName: "ActivitiesPlay",
                comment: "Plays the note or chord shown, on the learner's instrument.")
            } icon: {
              Image(systemName: "speaker.wave.2")
            }
          }
          .buttonStyle(.outline)
        }

        if score.instrument.drawing != .height {
          InstrumentPosition(
            drawing: score.instrument.drawing, position: position,
            positions: steps.compactMap(\.position)
          )
          .frame(maxWidth: 512, maxHeight: 320)
          .frame(maxWidth: .infinity)
        }

        if steps.count > 1 {
          chips
        }
      }
    }
    .followsLeftHanded()
    .onDisappear { sound.audio.close() }
  }

  /// A singer's notes climb as the voice does.
  private var chips: some View {
    let heights = steps.map { step in
      if case .height(let semitones, _) = step.position { semitones } else { 0 }
    }
    let lowest = heights.min() ?? 0

    return FlowLayout(spacing: 8, alignment: .bottom) {
      ForEach(Array(zip(steps, heights).enumerated()), id: \.offset) { index, item in
        let (step, height) = item
        Button {
          picked = index
          hear(index)
        } label: {
          StepChip(
            name: step.name, state: index == picked ? .now : .ahead, fill: .boxBackground
          )
          .typeStyle(.stepHeading.weight(.semibold))
          .frame(width: chip, height: chip * 0.86)
          .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(step.spokenName)
        .accessibilityAddTraits(index == picked ? .isSelected : [])
        .padding(.bottom, Double(height - lowest) * 12)
      }
    }
    .environment(\.layoutDirection, .leftToRight)
  }

  private func hear(_ index: Int) {
    sound.stop()
    sound.play([PlayNote(lasts: Self.length, midis: steps[index].midis())])
  }
}
