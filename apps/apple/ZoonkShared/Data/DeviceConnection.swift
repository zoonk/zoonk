import Network
import SwiftUI

@MainActor @Observable
final class DeviceConnection {
  static let shared = DeviceConnection()
  private let monitor = NWPathMonitor()
  private(set) var online = true

  private init() {
    monitor.pathUpdateHandler = { [weak self] path in
      let available = path.status == .satisfied
      Task { @MainActor [weak self] in self?.online = available }
    }
    monitor.start(queue: DispatchQueue(label: "com.zoonk.connection", qos: .utility))
  }
}

private struct Reconnect: ViewModifier {
  @Environment(\.scenePhase) private var phase
  let retry: () -> Void

  func body(content: Content) -> some View {
    content.onChange(of: DeviceConnection.shared.online) { _, online in
      if online, phase == .active { retry() }
    }
  }
}

extension View {
  func onReconnect(_ retry: @escaping () -> Void) -> some View {
    modifier(Reconnect(retry: retry))
  }
}
