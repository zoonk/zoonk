import SwiftUI

/// Over the picture, one thing at a time to touch: each touch says the next number, as a child counts
/// with a finger (main's `CountedThings`).
struct CountedThings: View {
  /// Teal 700, whatever the theme: the picture is on white paper in both.
  private static let ink = Color(red: 0, green: 0x78 / 255, blue: 0x6F / 255)
  /// Low enough on the first one that the thing itself stays in view.
  private static let hand = CGPoint(x: 0.6, y: 0.6)

  @Environment(\.lessonAudio) private var audio
  @Environment(LessonPromptAudio.self) private var prompt

  let things: [StepVoice.Counted]
  let cantListen: Bool

  var body: some View {
    GeometryReader { proxy in
      let boxes = things.map { $0.box(in: proxy.size) }

      ZStack(alignment: .topLeading) {
        ZStack(alignment: .topLeading) {
          ForEach(boxes.indices, id: \.self) { index in
            thing(index)
              // VoiceOver would read a row at a time, across both groups.
              .accessibilitySortPriority(Double(boxes.count - index))
              .frame(width: boxes[index].width, height: boxes[index].height)
              .offset(x: boxes[index].minX, y: boxes[index].minY)
          }
        }
        .accessibilityElement(children: .contain)

        // Over every ring, since one hangs into the box below it.
        ForEach(boxes.indices, id: \.self) { index in
          if let number = prompt.counted.number(of: index) {
            let size = min(max(boxes[index].height * 0.4, 16), 28)

            Text(number, format: .number)
              .font(.system(size: size * 0.6, weight: .semibold))
              .foregroundStyle(.white)
              .frame(width: size, height: size)
              .background(Self.ink, in: .circle)
              .offset(x: boxes[index].midX - size / 2, y: boxes[index].maxY - size / 2)
          }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)

        if !prompt.counted.hasBegun, let first = boxes.first {
          ToolHand()
            .environment(\.colorScheme, .light)
            .offset(
              x: first.minX + first.width * Self.hand.x,
              y: first.minY + first.height * Self.hand.y)
        }
      }
    }
  }

  private func thing(_ index: Int) -> some View {
    let number = prompt.counted.number(of: index)

    return Button {
      let said = things[prompt.counted.touch(index) - 1]
      if !cantListen, let url = said.audioUrl { prompt.say(url, audio: audio) }
    } label: {
      RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)
        .strokeBorder(number == nil ? .clear : Self.ink, lineWidth: 3)
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityLabel(Text(verbatim: number.map { things[$0 - 1].text } ?? "\(index + 1)"))
    .accessibilityAddTraits(number == nil ? [] : .isSelected)
  }
}

extension StepVoice.Counted {
  fileprivate func box(in picture: CGSize) -> CGRect {
    CGRect(
      x: left * picture.width, y: top * picture.height, width: width * picture.width,
      height: height * picture.height)
  }
}
