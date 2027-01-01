import SwiftUI
import WebKit

/// Main's `WatchVideo`: plays a company's own video over the page, from the host it's on. Nothing of
/// that host loads before the press, so it never learns who only read the lesson.
struct WatchVideoButton: View {
  @Environment(\.videoWatch) private var watch

  let video: ProductVideo
  /// In the middle of its picture, which is there to be played, and not in a corner of it.
  let isLarge: Bool

  var body: some View {
    if let watch {
      Button {
        watch.open(video.url)
      } label: {
        // It lies on any picture, light or dark, whatever the page wears.
        Image(systemName: "play.fill")
          .font(.system(size: isLarge ? 28 : 16))
          .foregroundStyle(.white)
          .frame(width: isLarge ? 64 : 36, height: isLarge ? 64 : 36)
          .background(.black.opacity(0.75), in: .circle)
          .overlay { Circle().strokeBorder(.white.opacity(0.3)) }
          .contentShape(MinimumHitArea())
      }
      .buttonStyle(.plain)
      .padding(isLarge ? 0 : 8)
      .accessibilityLabel(
        Text(
          "Watch: \(watch.title)", tableName: "Player",
          comment:
            "The play button on a picture, which opens a video of it. The value is what the lesson or the course is called."
        ))
    }
  }
}

extension View {
  /// Opens the videos on a page over it. It goes above whatever a turn of the device lays out again,
  /// since a video stays open through one. `site` is who shows the video, which its host asks for.
  func playsVideos(about title: String, from site: URL) -> some View {
    modifier(PlaysVideos(title: title, site: site))
  }
}

extension Brand {
  var videoSite: URL { URL(string: "https://\(slug).zoonk.app") ?? .zoonkSite }
}

extension URL {
  static let zoonkSite = URL(string: "https://www.zoonk.com")!
}

private struct VideoWatch {
  let title: String
  let open: @MainActor (URL) -> Void
}

extension EnvironmentValues {
  @Entry fileprivate var videoWatch: VideoWatch?
}

private struct PlaysVideos: ViewModifier {
  private struct Opened: Identifiable {
    let id: URL
  }

  @State private var opened: Opened?

  let title: String
  let site: URL

  func body(content: Content) -> some View {
    content
      .environment(\.videoWatch, VideoWatch(title: title) { opened = Opened(id: $0) })
      .presentsCover(item: $opened) { video in
        VideoScreen(url: video.id, title: title, site: site) { opened = nil }
      }
  }
}

private struct VideoScreen: View {
  @Environment(\.verticalSizeClass) private var verticalSizeClass
  @State private var player = VideoPlayerPage()

  let url: URL
  let title: String
  let site: URL
  let close: () -> Void

  /// A phone on its side: the video has the whole screen, with ✕ on its corner.
  private var fills: Bool { verticalSizeClass == .compact }

  var body: some View {
    NavigationStack {
      ZStack {
        if !player.isLoaded { ProgressView() }
        VideoPlayerView(page: player)
      }
      .aspectRatio(16 / 9, contentMode: .fit)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .ignoresSafeArea(.container, edges: fills ? .all : [])
      .background { Color.black.ignoresSafeArea() }
      .taskTitle(Text(verbatim: title), isShown: !fills)
      .toolbar(removing: fills ? .title : nil)
      .toolbarBackground(.hidden, for: .navigationBar)
      .toolbarColorScheme(.dark, for: .navigationBar)
      .taskClose {
        Button(role: .close) {
          player.stop()
          close()
        }
        .leavesOnEscape()
      }
    }
    .zoonkStyles()
    // Asked for as a preference, the page under it would stay dark once this closes.
    .environment(\.colorScheme, .dark)
    .onAppear { player.play(url, title: title, from: site) }
    .onDisappear { player.stop() }
  }
}

private struct VideoPlayerView: UIViewRepresentable {
  let page: VideoPlayerPage

  func makeUIView(context: Context) -> WKWebView { page.view }
  func updateUIView(_ view: WKWebView, context: Context) {}
}

/// A host's player, in a frame of a small page of the company's: some hosts refuse one that doesn't
/// say where it's shown.
@MainActor
@Observable
private final class VideoPlayerPage: NSObject, WKNavigationDelegate, WKUIDelegate {
  let view: WKWebView
  private(set) var isLoaded = false

  override init() {
    let configuration = WKWebViewConfiguration()
    configuration.allowsInlineMediaPlayback = true
    configuration.mediaTypesRequiringUserActionForPlayback = []
    configuration.preferences.isElementFullscreenEnabled = true
    configuration.websiteDataStore = .nonPersistent()
    view = WKWebView(frame: .zero, configuration: configuration)
    super.init()
    view.isOpaque = false
    view.backgroundColor = .clear
    view.scrollView.isScrollEnabled = false
    view.scrollView.contentInsetAdjustmentBehavior = .never
    view.navigationDelegate = self
    view.uiDelegate = self
  }

  func play(_ url: URL, title: String, from site: URL) {
    view.loadHTMLString(
      """
      <!doctype html>
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <style>html, body, iframe { border: 0; height: 100%; margin: 0; width: 100% } iframe { display: block }</style>
      <iframe allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen
        src="\(Self.escaped(url.absoluteString))" title="\(Self.escaped(title))"></iframe>
      """, baseURL: site)
  }

  func stop() {
    isLoaded = false
    view.pauseAllMediaPlayback()
    view.loadHTMLString("", baseURL: nil)
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { isLoaded = true }

  private static func escaped(_ text: String) -> String {
    text.replacing("&", with: "&amp;").replacing("\"", with: "&quot;").replacing("<", with: "&lt;")
  }

  func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction
  ) async -> WKNavigationActionPolicy {
    if action.navigationType == .linkActivated, action.targetFrame != nil {
      openOutside(action.request.url)
      return .cancel
    }

    // Nothing takes the player's place once it's there.
    return isLoaded && action.targetFrame?.isMainFrame == true ? .cancel : .allow
  }

  /// A link that asks for a window of its own.
  func webView(
    _ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
    for action: WKNavigationAction, windowFeatures: WKWindowFeatures
  ) -> WKWebView? {
    openOutside(action.request.url)
    return nil
  }

  private func openOutside(_ url: URL?) {
    if let url, url.scheme == "https" { UIApplication.shared.open(url) }
  }
}
