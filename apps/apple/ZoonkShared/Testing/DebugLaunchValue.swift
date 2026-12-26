#if DEBUG
  import Foundation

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

  /// A UI test launched the app.
  func isUITesting() -> Bool {
    ProcessInfo.processInfo.arguments.contains("--ui-testing")
  }
#endif
