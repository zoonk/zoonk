import AVFoundation
import SwiftUI

/// The pictures a child picks from, in the order they're drawn, by the server's names.
enum KeyPicture: String, CaseIterable {
  case sun, fish, house, apple, boat, star, tree, cat, ball, moon, flower, umbrella

  var name: LocalizedStringResource {
    switch self {
    case .sun: LocalizedStringResource("Sun", table: "Enter")
    case .fish:
      LocalizedStringResource(
        "Fish", table: "Enter", comment: "The animal, a picture a child taps.")
    case .house: LocalizedStringResource("House", table: "Enter")
    case .apple: LocalizedStringResource("Apple", table: "Enter")
    case .boat: LocalizedStringResource("Boat", table: "Enter")
    case .star:
      LocalizedStringResource(
        "Star", table: "Enter", comment: "In the sky, a picture a child taps.")
    case .tree: LocalizedStringResource("Tree", table: "Enter")
    case .cat: LocalizedStringResource("Cat", table: "Enter")
    case .ball:
      LocalizedStringResource(
        "Ball", table: "Enter", comment: "A beach ball, a picture a child taps.")
    case .moon: LocalizedStringResource("Moon", table: "Enter")
    case .flower: LocalizedStringResource("Flower", table: "Enter")
    case .umbrella: LocalizedStringResource("Umbrella", table: "Enter")
    }
  }
}

/// A child's pictures in order. None stays marked after the tap, so whoever sits beside them learns
/// nothing from the screen.
struct PictureStep: View {
  @Environment(\.horizontalSizeClass) private var sizeClass

  let number: Int
  let flow: EnterFlow

  @State private var isLoud = false
  @State private var voice = AVSpeechSynthesizer()

  var body: some View {
    ScrollView {
      VStack(spacing: 28) {
        VStack(spacing: 8) {
          Text(number, format: .number)
            .typeStyle(.pageTitle.monospacedDigit())
            .frame(width: 80, height: 80)
            .background(.muted, in: .circle)

          if let shown = flow.shownClass {
            Text(verbatim: shown.name)
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
          }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text("Tap your pictures", tableName: "Enter"))
        .accessibilityAddTraits(.isHeader)

        TappedDots(
          count: flow.isBusy ? EnterFlow.picturesToTap : flow.tapped.count, problem: flow.problem)

        LazyVGrid(
          columns: Array(
            repeating: GridItem(spacing: 10), count: sizeClass == .regular ? 4 : 3), spacing: 10
        ) {
          ForEach(KeyPicture.allCases, id: \.self) { picture in
            Button {
              if isLoud { say(picture) }
              flow.tap(picture: picture.rawValue)
            } label: {
              SquareTile {
                Image("Key/\(picture.rawValue)")
                  .resizable()
                  .scaledToFit()
                  .scaleEffect(0.62)
              }
            }
            .buttonStyle(TileStyle(shape: .rect(cornerRadius: 24)))
            .accessibilityLabel(Text(picture.name))
          }
        }
        .frame(maxWidth: 576)
      }
      .taskColumn()
    }
    .background(Color(.background))
    .toolbar {
      ToolbarItem(placement: .primaryAction) {
        Toggle(isOn: $isLoud) {
          Label {
            Text("Say each picture out loud", tableName: "Enter")
          } icon: {
            Image(systemName: isLoud ? "speaker.wave.2" : "speaker.slash")
          }
          .labelStyle(.iconOnly)
        }
        .toggleStyle(.button)
      }
    }
  }

  /// Said by the device itself, so nothing about a child leaves it.
  private func say(_ picture: KeyPicture) {
    let words = AVSpeechUtterance(string: String(localized: picture.name))
    words.voice = AVSpeechSynthesisVoice(language: Bundle.main.preferredLocalizations.first)
    voice.stopSpeaking(at: .immediate)
    voice.speak(words)
  }
}

/// How many are tapped, and never which.
private struct TappedDots: View {
  let count: Int
  let problem: EnterProblem?

  private var status: LocalizedStringResource {
    switch problem {
    case .wrong: LocalizedStringResource("Not those. Try again.", table: "Enter")
    case let problem?: problem.words
    case nil:
      LocalizedStringResource(
        "\(count) of \(EnterFlow.picturesToTap)", table: "Enter",
        comment: "How many pictures a child has tapped, of how many.")
    }
  }

  var body: some View {
    VStack(spacing: 12) {
      HStack(spacing: 12) {
        ForEach(0..<EnterFlow.picturesToTap, id: \.self) { index in
          if problem == .wrong {
            Image(systemName: "xmark")
              .typeStyle(.note.weight(.bold))
              .foregroundStyle(Color(.destructive))
          } else {
            Circle().fill(index < count ? Color(.foreground) : .surface3)
          }
        }
        .frame(width: 16, height: 16)
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(Text(status))
      .announcesStatus(count > 0 || problem != nil ? String(localized: status) : nil)

      if let problem, problem != .wrong { FailureLine(message: problem.words) }
    }
  }
}
