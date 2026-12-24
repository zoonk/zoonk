import SwiftUI
import WebKit

/// The translator, which loads on the first press and never before, since it's heavy, and stays for
/// the visit. While it's open it follows the page.
struct Signer: View {
  /// Long enough for its 20 megabytes on a slow connection.
  private static let patience = Duration.seconds(90)

  @Environment(\.horizontalSizeClass) private var sizeClass
  @State private var translator: Translator?

  let choice: SigningChoice
  let words: String?

  private var isShown: Bool { choice.isOpen && words != nil }

  var body: some View {
    let size =
      sizeClass == .regular ? CGSize(width: 280, height: 392) : CGSize(width: 224, height: 314)

    ZStack(alignment: .bottom) {
      if let translator {
        TranslatorView(translator: translator)

        switch translator.state {
        case .loading: ProgressView().frame(maxHeight: .infinity)
        case .signing: EmptyView()
        case .failed:
          Text("It didn’t open. Check the connection and try again.", tableName: "Study")
            .typeStyle(.note)
            .padding(12)
            .panel()
            .announcesStatus(
              String(
                localized: "It didn’t open. Check the connection and try again.", table: "Study"))
        }
      }
    }
    .frame(width: size.width, height: size.height)
    .padding(.trailing, 8)
    .padding(.bottom, 96)
    // It stays in memory while it's hidden, and out of the way of a finger and of VoiceOver.
    .opacity(isShown ? 1 : 0)
    .allowsHitTesting(isShown)
    .accessibilityHidden(!isShown)
    .task(id: isShown) {
      guard isShown else { return }
      // One that failed is asked for again from nothing.
      if translator == nil || translator?.state == .failed { translator = Translator() }
      let opened = translator
      if let words { opened?.sign(words) }
      try? await Task.sleep(for: Self.patience)
      if !Task.isCancelled { opened?.giveUp() }
    }
    .onChange(of: words) { if isShown, let words { translator?.sign(words) } }
    .onChange(of: translator?.wasClosed) {
      if translator?.wasClosed == true { choice.isOpen = false }
    }
  }
}

/// It runs in a page of ours that holds nothing, so it can't read who's signed in or anything else of
/// the app.
@MainActor
@Observable
final class Translator: NSObject {
  enum State {
    case failed, loading, signing
  }

  private static let handler = "zoonkSigning"

  private(set) var state = State.loading
  /// They closed it from its own button.
  private(set) var wasClosed = false

  @ObservationIgnored fileprivate let view: WKWebView
  @ObservationIgnored private var words: String?
  @ObservationIgnored private var isLoaded = false

  override init() {
    let configuration = WKWebViewConfiguration()
    configuration.websiteDataStore = .nonPersistent()
    configuration.allowsInlineMediaPlayback = true
    view = WKWebView(frame: .zero, configuration: configuration)
    super.init()
    view.isOpaque = false
    view.backgroundColor = .clear
    view.scrollView.isScrollEnabled = false
    view.navigationDelegate = self
    configuration.userContentController.add(WeakHandler(self), name: Self.handler)
    view.loadHTMLString(
      TranslatorPage.around(TranslatorPage.vlibras, handler: Self.handler), baseURL: nil)
  }

  func sign(_ next: String) {
    words = next
    wasClosed = false
    send()
  }

  func giveUp() {
    if state == .loading { state = .failed }
  }

  private func send() {
    guard isLoaded, let words else { return }
    view.callAsyncJavaScript("sign(words)", arguments: ["words": words], in: nil, in: .page)
  }

  fileprivate func hear(_ news: String) {
    switch news {
    case "loaded":
      isLoaded = true
      send()
    case "signing": state = .signing
    case "failed": state = .failed
    case "closed": wasClosed = true
    default: break
    }
  }
}

extension Translator: WKNavigationDelegate {
  /// It never leads out of itself: only what's framed in our page loads, and our page only once.
  func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction
  ) async -> WKNavigationActionPolicy {
    guard action.targetFrame?.isMainFrame == true else {
      return action.targetFrame == nil ? .cancel : .allow
    }

    return action.request.url?.absoluteString == "about:blank" ? .allow : .cancel
  }

  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    state = .failed
  }
}

/// The page's handlers are kept by the web view, which would keep the translator with them.
private final class WeakHandler: NSObject, WKScriptMessageHandler {
  weak var translator: Translator?

  init(_ translator: Translator) {
    self.translator = translator
  }

  func userContentController(
    _ controller: WKUserContentController, didReceive message: WKScriptMessage
  ) {
    // The translator's own frame reaches this too, and only our page speaks for it.
    guard message.frameInfo.isMainFrame, let news = message.body as? String else { return }
    translator?.hear(news)
  }
}

private struct TranslatorView: UIViewRepresentable {
  let translator: Translator

  func makeUIView(context: Context) -> UIView {
    let room = UIView()
    room.backgroundColor = .clear
    return room
  }

  func updateUIView(_ room: UIView, context: Context) {
    guard translator.view.superview !== room else { return }
    for old in room.subviews { old.removeFromSuperview() }
    translator.view.frame = room.bounds
    translator.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    room.addSubview(translator.view)
  }
}
