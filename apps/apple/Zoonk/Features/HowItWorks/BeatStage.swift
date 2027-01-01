import SwiftUI

extension EnvironmentValues {
  /// A drawing's unit, main's `em`: everything in it is a multiple of this, so it keeps its shape at
  /// any size.
  @Entry var drawingEm: CGFloat = 16
  /// What a drawing tints a part of a card with: a stage's cards in the dark take a lighter one.
  @Entry var drawingFill = Color.muted
}

/// What lies on a drawing's stage. In the dark a card is the lighter surface, so it steps up from the
/// stage instead of sinking into it.
enum StagePaint {
  static let stage = adaptive(.muted, dark: .card)
  static let card = adaptive(.card, dark: .surface3)
  static let fill = Color(
    uiColor: UIColor { traits in
      traits.userInterfaceStyle == .dark
        ? UIColor(resource: .foreground).resolvedColor(with: traits).withAlphaComponent(0.1)
        : UIColor(resource: .muted).resolvedColor(with: traits)
    })

  /// The page's line is nearly a dark card's own color.
  static let line = Color(
    uiColor: UIColor { traits in
      traits.userInterfaceStyle == .dark && traits.accessibilityContrast != .high
        ? UIColor(resource: .foreground).resolvedColor(with: traits).withAlphaComponent(0.12)
        : UIColor(resource: .border).resolvedColor(with: traits)
    })

  private static func adaptive(_ light: ColorResource, dark: ColorResource) -> Color {
    Color(
      uiColor: UIColor { traits in
        UIColor(resource: traits.userInterfaceStyle == .dark ? dark : light)
          .resolvedColor(with: traits)
      })
  }
}

/// Main's `Stage`: a moment of studying drawn twice, what a learner knows from elsewhere in the middle
/// and ours as the card their press brings in. The words beside it say the same, so VoiceOver skips
/// it, and it scales with the screen, never with the text size.
struct BeatStage<Usual: View, Card: View>: View {
  let isTurned: Bool
  /// What was there turns into the card. Otherwise it stays in sight behind it, to compare.
  var becomes = false
  @ViewBuilder let usual: Usual
  @ViewBuilder let card: Card

  @Environment(\.drawingEm) private var em
  @Environment(\.celebrates) private var celebrates
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.colorScheme) private var colorScheme

  var body: some View {
    GeometryReader { room in
      let isWide = room.size.width >= 34 * em

      ZStack {
        usual
          .visualEffect { [em, isTurned, becomes, width = room.size.width] content, usual in
            let isBehind = isTurned && !becomes
            let x = isWide ? usual.size.width / 2 - width / 2 + 1.5 * em : 0
            let y = isWide ? 0 : usual.size.height / 2 - 9.9 * em

            return
              content
              .scaleEffect(isBehind ? (isWide ? 0.9 : 0.94) : 1)
              .offset(x: isBehind ? x : 0, y: isBehind ? y : 0)
          }
          .compositingGroup()
          .opacity(isTurned && becomes ? 0 : 1)
          .animation(
            celebrates && !reduceMotion
              ? .timingCurve(0.22, 1, 0.36, 1, duration: .settle) : nil,
            value: isTurned)

        if isTurned {
          if becomes {
            surface(card.frame(maxWidth: .infinity))
              .frame(maxWidth: 23 * em)
              .padding(.horizontal, em)
          } else {
            surface(card.frame(maxWidth: .infinity, maxHeight: .infinity))
              .padding(.top, (isWide ? 1.5 : 6.4) * em)
              .padding(.bottom, (isWide ? 1.5 : 1) * em)
              .padding(.leading, isWide ? room.size.width * 0.47 : em)
              .padding(.trailing, (isWide ? 1.5 : 1) * em)
          }
        }
      }
      .frame(width: room.size.width, height: room.size.height)
      .foregroundStyle(Color(.foreground))
      .environment(\.drawingFill, StagePaint.fill)
    }
    .frame(height: 22 * em)
    .background(StagePaint.stage)
    .clipShape(.rect(cornerRadius: 1.25 * em, style: .continuous))
    .dynamicTypeSize(.large)
    .accessibilityHidden(true)
  }

  private func surface(_ content: some View) -> some View {
    let shape = RoundedRectangle(cornerRadius: 1.1 * em, style: .continuous)

    return
      content
      .clipShape(shape)
      .background {
        shape
          .fill(StagePaint.card)
          .shadow(
            color: .black.opacity(colorScheme == .dark ? 0.4 : 0.14), radius: em, y: 0.5 * em)
      }
      .settles(from: 0.94)
  }
}

extension View {
  /// What everything loose on a stage is made of: a white card with a soft shadow.
  func looseCard(_ shape: some Shape, em: CGFloat) -> some View {
    background {
      shape
        .fill(StagePaint.card)
        .shadow(color: .black.opacity(0.1), radius: 0.5 * em, y: 0.3 * em)
    }
  }
}

/// A shape on the first part of its row.
struct LeadingShare<Base: Shape>: Shape {
  let share: Double
  let base: Base

  func path(in rect: CGRect) -> Path {
    base.path(
      in: CGRect(x: rect.minX, y: rect.minY, width: rect.width * share, height: rect.height))
  }
}

/// One of main's drawings, from its own square box to the room it's given.
struct SVGShape: Shape {
  let path: String
  let box: Double

  func path(in rect: CGRect) -> Path {
    Path(svg: path).applying(
      CGAffineTransform(translationX: rect.minX, y: rect.minY)
        .scaledBy(x: rect.width / box, y: rect.height / box))
  }
}

/// A line of text on one of our cards, where what it says doesn't matter.
struct TextLine: View {
  let share: Double
  var color = Color(.foreground).opacity(0.15)
  /// In `em`.
  var height = 0.5

  @Environment(\.drawingEm) private var em

  var body: some View {
    LeadingShare(share: share, base: Capsule())
      .fill(color)
      .frame(height: height * em)
  }
}

/// The learner's place in a list: the next one's blue dot with its halo, or one still ahead.
struct PlaceDot: View {
  var isNext = false

  @Environment(\.drawingEm) private var em

  var body: some View {
    Circle()
      .fill(isNext ? Color.success : Color(.foreground).opacity(0.2))
      .frame(width: 0.55 * em, height: 0.55 * em)
      .background {
        if isNext {
          Circle()
            .fill(Color.success.opacity(0.25))
            .padding(-0.22 * em)
        }
      }
  }
}

/// Words in a drawing, `size` in `em`.
struct DrawnText: View {
  let text: Text
  var size = 1.0
  var weight = Font.Weight.regular

  @Environment(\.drawingEm) private var em
  @Environment(\.legibilityWeight) private var legibility

  init(_ text: Text, size: Double = 1, weight: Font.Weight = .regular) {
    self.text = text
    self.size = size
    self.weight = weight
  }

  var body: some View {
    text.font(TypeStyle.drawn(size * em, weight, legibility: legibility))
  }
}

/// A symbol in a drawing, `size` in `em`.
struct DrawnSymbol: View {
  let name: String
  let size: Double
  var weight = Font.Weight.regular

  @Environment(\.drawingEm) private var em

  var body: some View {
    Image(systemName: name)
      .font(.system(size: size * em, weight: weight))
  }
}

extension View {
  /// Main's `animate-travel`: a part of a drawing moves from `start` to its place as the card lands.
  func travels(from start: CGSize) -> some View {
    modifier(Travels(start: start))
  }

  /// Main's `animate-fill`: a bar fills from its start.
  func fillsFromStart() -> some View {
    modifier(FillsFromStart())
  }
}

private struct Travels: ViewModifier {
  let start: CGSize

  @Environment(\.celebrates) private var celebrates
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var hasArrived = false

  func body(content: Content) -> some View {
    let isWaiting = celebrates && !reduceMotion && !hasArrived

    content
      .offset(isWaiting ? start : .zero)
      .task {
        guard isWaiting else { return }
        withAnimation(.timingCurve(0.45, 0, 0.55, 1, duration: 0.42).delay(0.2)) {
          hasArrived = true
        }
      }
  }
}

private struct FillsFromStart: ViewModifier {
  @Environment(\.celebrates) private var celebrates
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var isFilled = false

  func body(content: Content) -> some View {
    let isWaiting = celebrates && !reduceMotion && !isFilled

    content
      .scaleEffect(x: isWaiting ? 0 : 1, anchor: .leading)
      .task {
        guard isWaiting else { return }
        withAnimation(.easeOut(duration: .fill)) { isFilled = true }
      }
  }
}
