import SwiftUI

struct CourseArtwork: View {
  @Environment(\.imageLoader) private var images
  @Environment(SessionStore.self) private var session: SessionStore?

  let imageURL: URL?
  var cornerRadius: CGFloat = 16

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
      Color.muted

      Image(systemName: "book.closed.fill")
        .typeStyle(.heroTitle.weight(.medium).symbol())
        .symbolRenderingMode(.hierarchical)
        .foregroundStyle(Color.mutedForeground)
    }
  }
}

#Preview {
  CourseArtwork(imageURL: nil)
    .frame(width: 80)
    .padding()
}
