import SwiftUI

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
