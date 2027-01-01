import AVFoundation
import SwiftUI

/// What a child hears: how fast they read, compared only with themselves, and a few words to say
/// again.
struct ReadingEnd: View {
  /// The web's `text-7xl`: the one thing on the page a child looks for.
  private static let number = TypeStyle(
    size: 72, relativeTo: .largeTitle, weight: .bold, tracking: -0.025, isTabular: true,
    lineHeight: 1)

  @Environment(\.dismiss) private var dismiss

  let text: TextToReadAloud
  let result: ReadingResult
  /// Nil where the device can't listen.
  let onAgain: (() -> Void)?

  var body: some View {
    let growth = ReadingMonth.growth(in: text.thisMonth, of: text.months, pace: result.pace)

    ScrollView {
      VStack(alignment: .leading, spacing: 40) {
        VStack(alignment: .leading, spacing: result.pace == nil ? 6 : 24) {
          title(growth.dropLast().last)
            .typeStyle(.pageTitle)
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityAddTraits(.isHeader)

          if let pace = result.pace {
            VStack(alignment: .leading, spacing: 4) {
              Text(pace, format: .number.locale(.appLanguage))
                .typeStyle(Self.number)
                .lineLimit(1)
                .minimumScaleFactor(0.5)
              Text(
                "words a minute", tableName: "Study",
                comment: "Under a number: how fast a child reads."
              )
              .typeStyle(.wideAnswer)
              .foregroundStyle(.mutedForeground)
            }
            .accessibilityElement(children: .combine)
          } else {
            Text(
              "We couldn’t hear it well. Your teacher can listen instead.", tableName: "Study",
              comment:
                "After a child read aloud and the sound wasn't clear enough. It isn't their fault."
            )
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
          }
        }

        if !growth.isEmpty { MonthBars(months: growth) }
        if !result.hardWords.isEmpty {
          HardWords(words: result.hardWords, language: text.language)
        }
      }
      .taskColumn(alignment: .leading)
    }
    .bottomBar {
      if let onAgain {
        Button(action: onAgain) {
          Text(
            "Read it again", tableName: "Study",
            comment: "[aloud] Reads the same text aloud once more.")
        }
        .buttonStyle(.outline)
      }
      Button {
        dismiss()
      } label: {
        DoneLabel()
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }

  private func title(_ before: ReadingMonth?) -> Text {
    guard let before else {
      return Text(
        "You read it", tableName: "Study", comment: "A child finished reading a text aloud.")
    }

    let day = "\(before.month)-01"
    let month = PlanDate.format(day, .sentenceMonth, today: day)
    return Text(
      "You read faster than in \(month)", tableName: "Study",
      comment:
        "A child read aloud faster than they did in an earlier month, such as November.")
  }
}

/// Their own months side by side.
private struct MonthBars: View {
  let months: [ReadingMonth]

  var body: some View {
    let most = Double(months.map(\.pace).max() ?? 1)

    HStack(alignment: .bottom, spacing: 12) {
      ForEach(Array(months.enumerated()), id: \.offset) { index, one in
        let day = "\(one.month)-01"

        VStack(spacing: 12) {
          RoundedRectangle(cornerRadius: Radius.lg)
            .fill(index == months.count - 1 ? Color(.success) : .surface3)
            .frame(height: 168 * Double(one.pace) / most)
          Text(verbatim: PlanDate.format(day, .rowMonth, today: day))
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
        .accessibilityValue(Text(one.pace, format: .number))
      }
    }
  }
}

/// The words to say once more, each said by the device when it can.
private struct HardWords: View {
  let words: [String]
  let language: String
  @State private var voice = DeviceVoice()

  var body: some View {
    let speaker = AVSpeechSynthesisVoice(language: language)

    VStack(alignment: .leading, spacing: 12) {
      Text(
        "Say these again", tableName: "Study",
        comment: "Over a few words a child found hard while reading aloud."
      )
      .sectionTitleStyle()

      FlowLayout(spacing: 8) {
        ForEach(words, id: \.self) { word in
          if let speaker {
            Button {
              voice.say(word, as: speaker)
            } label: {
              Label {
                Text(verbatim: word)
              } icon: {
                Image(systemName: "speaker.wave.2")
              }
            }
            .buttonStyle(.outline)
            .controlSize(.large)
            .accessibilityLabel(Text("Hear \(word)", tableName: "Study"))
          } else {
            Text(verbatim: word)
              .typeStyle(.rowTitle)
              .padding(.horizontal, 16)
              .frame(minHeight: 44)
              .background(.muted, in: .rect(cornerRadius: Radius.lg))
          }
        }
      }
    }
    .onDisappear { voice.stop() }
  }
}

/// Says a few words with a voice that lives on the device, so nothing about a child leaves it.
@MainActor
private final class DeviceVoice {
  private let synthesizer = AVSpeechSynthesizer()

  func say(_ words: String, as voice: AVSpeechSynthesisVoice) {
    stop()
    try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
    let said = AVSpeechUtterance(string: words)
    said.voice = voice
    synthesizer.speak(said)
  }

  func stop() {
    if synthesizer.isSpeaking { synthesizer.stopSpeaking(at: .immediate) }
  }
}
