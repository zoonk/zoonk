import SwiftUI

/// A real picture of a product: the part of it that matters, still or moving, and the one thing to
/// press on it. Pressing it goes on, as it would in the product. It fills the room it's given, which
/// `aspectRatio` says the shape of.
struct ProductPicture: View {
  @Environment(\.imageLoader) private var images
  @Environment(SessionStore.self) private var session: SessionStore?

  let image: LessonStepImage
  var frame = PictureArea.whole
  var ring: PictureArea?
  /// What the screen's own words call it.
  var ringName: String?
  /// False while its screen waits beside the one in view, so nothing on it moves.
  var isInView = true
  let pressRing: () -> Void

  var aspectRatio: Double { frame.aspectRatio(of: image.pixels) }

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)

    GeometryReader { proxy in
      let whole = frame.pictureSize(filling: proxy.size)

      ZStack(alignment: .topLeading) {
        still
          .frame(width: whole.width, height: whole.height)
          .overlay {
            if let clip = image.clip.flatMap({ URL(string: $0.url) }) {
              ProductClip(url: clip, isInView: isInView)
            }
          }
          .offset(x: -frame.x * whole.width, y: -frame.y * whole.height)
      }
      .frame(width: proxy.size.width, height: proxy.size.height, alignment: .topLeading)
      .background(.muted)
      .clipShape(shape)
      .overlay { shape.strokeBorder(.border) }
      .overlayPreferenceValue(ClipControlKey.self, alignment: .bottomTrailing) { control in
        if let control { ClipControlButton(control: control) }
      }

      if let ring {
        let place = frame.ringPlace(around: ring, in: proxy.size)

        ProductRing(name: ringName, isInView: isInView, pressRing: pressRing)
          .frame(width: place.width, height: place.height)
          .offset(x: place.minX, y: place.minY)
      }
    }
  }

  @ViewBuilder private var still: some View {
    if let images, let url = URL(string: image.url) {
      ArtworkImage(
        loader: images,
        token: images.requiresSession(url) ? session?.authenticatedSession?.bearerToken : nil,
        url: url
      ) { phase in
        switch phase {
        case .loaded(let picture):
          picture
            .resizable()
            .accessibilityLabel(Text(verbatim: image.alt ?? ""))
        case .loading:
          Color.clear
        case .failed:
          LessonPicturePlaceholder(alt: image.alt, isDrawing: false)
        }
      }
    }
  }
}

extension LessonStepImage {
  /// Its size, or the shape a screen's picture is drawn at while it doesn't say.
  @MainActor fileprivate var pixels: CGSize {
    guard let width, let height, width > 0, height > 0 else {
      return CGSize(width: LessonPicturePlaceholder.screenAspectRatio, height: 1)
    }
    return CGSize(width: width, height: height)
  }
}

extension LessonStep {
  /// A screen's real picture of a product; nil for a picture drawn for the lesson.
  @MainActor
  func productPicture(
    always: Bool = false, isInView: Bool = true, pressRing: @escaping () -> Void
  ) -> ProductPicture? {
    guard let image else { return nil }
    guard case .explanation(let content) = content else {
      return always ? ProductPicture(image: image, isInView: isInView, pressRing: pressRing) : nil
    }
    guard always || image.clip != nil || content.frame != nil || content.ring != nil else {
      return nil
    }

    return ProductPicture(
      image: image, frame: content.frame ?? .whole, ring: content.ring,
      ringName: content.ring == nil
        ? nil : content.text.firstMatch(of: /\*\*([^*]+)\*\*/).map { String($0.1) },
      isInView: isInView, pressRing: pressRing)
  }
}

/// Three pulses say where to press, and then it holds still.
private struct ProductRing: View {
  private nonisolated static let pulses = 3.0
  private static let pulse = 1.8
  private static let wait = 0.6

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  /// Changes each time its screen comes into view, which starts the pulses again.
  @State private var arrivals = 0

  let name: String?
  let isInView: Bool
  let pressRing: () -> Void

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)

    Button(action: pressRing) {
      Color.clear
        .overlay {
          shape.inset(by: 1.5).strokeBorder(Color(.background), lineWidth: 2.5)
          shape.inset(by: -1.5).strokeBorder(Color(.background), lineWidth: 2)
          shape.strokeBorder(.vizAccent, lineWidth: 3)
        }
        .contentShape(MinimumHitArea())
    }
    .buttonStyle(.plain)
    .background { halo(shape) }
    .onChange(of: isInView, initial: true) { if isInView { arrivals += 1 } }
    .accessibilityLabel(
      name.map { Text(verbatim: $0) }
        ?? Text(
          "Press here to go on", tableName: "Player",
          comment:
            "Read by screen readers for the outlined part of a product's picture, which goes on to the next screen when pressed."
        ))
  }

  @ViewBuilder private func halo(_ shape: RoundedRectangle) -> some View {
    if reduceMotion {
      Self.ring(shape, width: 10).opacity(0.6)
    } else {
      Color.clear
        .keyframeAnimator(initialValue: 0.0, trigger: arrivals) { content, progress in
          let isPulsing = isInView && progress > 0 && progress < Self.pulses
          let part = 1 - pow(1 - progress.truncatingRemainder(dividingBy: 1), 2)
          content.overlay { Self.ring(shape, width: 14 * part).opacity(isPulsing ? 1 - part : 0) }
        } keyframes: { _ in
          LinearKeyframe(0, duration: Self.wait)
          LinearKeyframe(Self.pulses, duration: Self.pulses * Self.pulse)
        }
    }
  }

  /// Outside the button, so what's on it stays clear.
  private nonisolated static func ring(_ shape: RoundedRectangle, width: Double) -> some View {
    shape.inset(by: -width / 2).stroke(Color.vizAccent.opacity(0.3), lineWidth: width)
  }
}
