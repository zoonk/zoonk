#if DEBUG
  import SwiftUI

  /// A Debug launch setting, from the environment or as a launch argument (`-KEY value`): device
  /// tools pass launch arguments but no launch environment. The argument is read as given, since
  /// UserDefaults parses it as a property list and drops JSON.
  func debugLaunchValue(_ key: String) -> String? {
    let process = ProcessInfo.processInfo
    if let value = process.environment[key] {
      return value
    }

    guard let flag = process.arguments.lastIndex(of: "-\(key)"),
      process.arguments.indices.contains(flag + 1)
    else {
      return nil
    }

    return process.arguments[flag + 1]
  }

  /// `ZOONK_DEBUG_LINK` opens an app path as a link to it would (`/learn/{id}`,
  /// `/conversation/{id}`, `/start/{goalId}`), since the simulator sends a local universal link to
  /// Safari. The link is also a launch argument (`-ZOONK_DEBUG_LINK /start/{goalId}`), which device
  /// tools can pass.
  /// `ZOONK_DEBUG_SIGN_IN_EMAIL` and `ZOONK_DEBUG_SIGN_IN_CODE` (a code from the local mailbox)
  /// sign in first, from the environment or as launch arguments like the link. The link waits for
  /// that sign-in, since switching from a restored account closes every task the previous one had
  /// open.
  struct DebugLaunch: ViewModifier {
    @Environment(AppRouter.self) private var router
    @Environment(SessionStore.self) private var session
    @State private var signInFinished = false
    @State private var didOpen = false

    func body(content: Content) -> some View {
      content
        .task {
          if let email = debugLaunchValue("ZOONK_DEBUG_SIGN_IN_EMAIL"),
            let code = debugLaunchValue("ZOONK_DEBUG_SIGN_IN_CODE")
          {
            _ = await session.signInWithEmailCode(email: email, code: code)
          }

          signInFinished = true
        }
        .onChange(of: signInFinished && session.state != .restoring, initial: true) {
          _, isReady in
          if isReady, !didOpen,
            let path = debugLaunchValue("ZOONK_DEBUG_LINK") ?? DebugLesson.link,
            let url = URL(string: "https://zoonk.com\(path)")
          {
            didOpen = true
            router.open(url: url)
          }
        }
    }
  }
#endif
