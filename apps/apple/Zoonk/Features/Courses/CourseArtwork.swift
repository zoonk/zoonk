import SwiftUI

struct CourseArtwork: View {
  @Environment(\.imageLoader) private var images
  @Environment(SessionStore.self) private var session: SessionStore?

  let imageURL: URL?
  var cornerRadius: CGFloat = 16
  var symbolTint: Color?
  var systemImage = "book.closed.fill"

  var body: some View {
    Group {
      if let imageURL, let images {
        ArtworkImage(
          loader: images,
          token: session?.authenticatedSession?.bearerToken,
          url: imageURL
        ) { phase in
          artwork(phase)
        }
      } else {
        fallback
      }
    }
    .aspectRatio(1, contentMode: .fit)
    .background(Color.card)
    .clipShape(RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
    .contentShape(RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
    .accessibilityHidden(true)
  }

  @ViewBuilder
  private func artwork(_ phase: ArtworkPhase) -> some View {
    switch phase {
    case .loaded(let image):
      image
        .resizable()
        .scaledToFill()
    case .loading:
      fallback.redacted(reason: .placeholder)
    case .failed:
      fallback
    }
  }

  private var fallback: some View {
    ZStack {
      fallbackBackground

      Image(systemName: systemImage)
        .typeStyle(.heroTitle.weight(.medium))
        .symbolRenderingMode(.hierarchical)
        .foregroundStyle(fallbackForeground)
    }
  }

  private var fallbackBackground: Color {
    symbolTint?.opacity(0.12) ?? Color.muted
  }

  private var fallbackForeground: Color {
    symbolTint?.mix(with: .primary, by: 0.35) ?? Color.mutedForeground
  }
}

#Preview {
  CourseArtwork(imageURL: nil)
    .frame(width: 80)
    .padding()
}
