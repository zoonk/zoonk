import AVFoundation
import SwiftUI

/// What the camera sees, or, once it can't open, `off`: what to do instead, and how to turn it on.
struct CameraGate<Picture: View>: View {
  @Environment(\.openURL) private var openURL
  @Environment(\.scenePhase) private var scenePhase
  @State private var access = AVCaptureDevice.authorizationStatus(for: .video)

  let off: Text
  /// There's no camera at all.
  var missing: () -> Void = {}
  @ViewBuilder let picture: Picture

  var body: some View {
    Group {
      if canSee {
        picture
      } else {
        VStack(alignment: .leading, spacing: 16) {
          if access != .notDetermined { off.typeStyle(.body) }

          if access == .denied {
            Button {
              if let settings = URL(string: UIApplication.openSettingsURLString) {
                openURL(settings)
              }
            } label: {
              Text("Turn on the camera", tableName: "Enter")
            }
            .buttonStyle(.outline)
          }
        }
        .padding(20)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(.muted)
      }
    }
    .task {
      if access == .notDetermined, !Self.isStored {
        _ = await AVCaptureDevice.requestAccess(for: .video)
        access = AVCaptureDevice.authorizationStatus(for: .video)
      }
      if access == .authorized, !Self.hasCamera { missing() }
    }
    .onChange(of: scenePhase) { access = AVCaptureDevice.authorizationStatus(for: .video) }
  }

  private var canSee: Bool { Self.isStored || (access == .authorized && Self.hasCamera) }

  private static var hasCamera: Bool { AVCaptureDevice.default(for: .video) != nil }

  /// A test's picture stands in for the camera a simulator doesn't have.
  private static var isStored: Bool {
    #if DEBUG
      StoredCamera.picture != nil
    #else
      false
    #endif
  }
}
