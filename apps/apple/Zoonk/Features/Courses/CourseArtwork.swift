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

enum ArtworkPhase {
  case failed
  case loaded(Image)
  case loading
}

/// A picture from the app's loader, which keeps what it decoded so one shown again is there at once.
struct ArtworkImage<Content: View>: View {
  @State private var phase = ArtworkPhase.loading

  let loader: ImageLoader
  let token: String?
  let url: URL
  @ViewBuilder let content: (ArtworkPhase) -> Content

  var body: some View {
    // A picture already in memory shows in the first frame, before the task runs.
    content(loader.cachedImage(for: url, token: token).map { .loaded(Image(uiImage: $0)) } ?? phase)
      .task(id: ArtworkRequest(token: token, url: url)) {
        await load()
      }
  }

  private func load() async {
    phase = .loading
    let image = await loader.image(for: url, token: token)

    guard !Task.isCancelled else {
      return
    }

    phase = image.map { .loaded(Image(uiImage: $0)) } ?? .failed
  }
}

private struct ArtworkRequest: Equatable {
  let token: String?
  let url: URL
}

#Preview {
  CourseArtwork(imageURL: nil)
    .frame(width: 80)
    .padding()
}
