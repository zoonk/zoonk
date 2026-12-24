@preconcurrency import AVFoundation
import SwiftUI

/// The camera, looking for the square on a card. Nothing it sees is kept, drawn or sent.
struct SquareCamera: View {
  @Environment(\.openURL) private var openURL
  @Environment(\.scenePhase) private var scenePhase
  @State private var access = AVCaptureDevice.authorizationStatus(for: .video)

  let onSquare: (String) -> Void

  private var canSee: Bool {
    access == .authorized && AVCaptureDevice.default(for: .video) != nil
  }

  var body: some View {
    Group {
      if canSee {
        SquareCameraView(onSquare: onSquare)
          .overlay {
            RoundedRectangle(cornerRadius: 16)
              .strokeBorder(.white.opacity(0.9), lineWidth: 4)
              .padding(56)
              .allowsHitTesting(false)
          }
          .accessibilityElement()
          .accessibilityLabel(Text("What the camera sees", tableName: "Enter"))
      } else {
        VStack(alignment: .leading, spacing: 16) {
          if access != .notDetermined {
            Text(
              "The camera is off here. Turn it on, or use your class’s code.", tableName: "Enter"
            )
            .typeStyle(.body)
          }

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
    .aspectRatio(1, contentMode: .fit)
    .frame(maxWidth: 384)
    .clipShape(.rect(cornerRadius: 24))
    .frame(maxWidth: .infinity)
    .task {
      if access == .notDetermined {
        _ = await AVCaptureDevice.requestAccess(for: .video)
        access = AVCaptureDevice.authorizationStatus(for: .video)
      }
    }
    .onChange(of: scenePhase) { access = AVCaptureDevice.authorizationStatus(for: .video) }
  }
}

private struct SquareCameraView: UIViewRepresentable {
  let onSquare: (String) -> Void

  func makeUIView(context: Context) -> PreviewView {
    let view = PreviewView()
    view.start(reading: onSquare)
    return view
  }

  func updateUIView(_ view: PreviewView, context: Context) { view.onSquare = onSquare }

  static func dismantleUIView(_ view: PreviewView, coordinator: ()) { view.stop() }
}

private final class PreviewView: UIView, AVCaptureMetadataOutputObjectsDelegate {
  override static var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }

  var onSquare: ((String) -> Void)?
  private let camera = CameraSession()

  func start(reading onSquare: @escaping (String) -> Void) {
    self.onSquare = onSquare
    guard let preview = layer as? AVCaptureVideoPreviewLayer else { return }
    preview.session = camera.session
    preview.videoGravity = .resizeAspectFill
    camera.start(delegate: self)
  }

  func stop() { camera.stop() }

  override func layoutSubviews() {
    super.layoutSubviews()
    // The picture stays upright as an iPad turns.
    guard let preview = layer as? AVCaptureVideoPreviewLayer, let connection = preview.connection,
      let turn = window?.windowScene?.effectiveGeometry.interfaceOrientation
    else {
      return
    }

    let angle: CGFloat =
      switch turn {
      case .landscapeLeft: 180
      case .landscapeRight: 0
      case .portraitUpsideDown: 270
      default: 90
      }
    if connection.isVideoRotationAngleSupported(angle) { connection.videoRotationAngle = angle }
  }

  func metadataOutput(
    _ output: AVCaptureMetadataOutput, didOutput found: [AVMetadataObject],
    from connection: AVCaptureConnection
  ) {
    for case let square as AVMetadataMachineReadableCodeObject in found {
      if let held = square.stringValue { onSquare?(held) }
    }
  }
}

/// Starting and stopping a camera waits for it, so it happens off the main thread.
private final class CameraSession: @unchecked Sendable {
  let session = AVCaptureSession()
  private let queue = DispatchQueue(label: "com.zoonk.schools.camera")

  func start(delegate: any AVCaptureMetadataOutputObjectsDelegate) {
    guard let camera = AVCaptureDevice.default(for: .video),
      let input = try? AVCaptureDeviceInput(device: camera), session.canAddInput(input)
    else {
      return
    }

    let output = AVCaptureMetadataOutput()
    session.beginConfiguration()
    session.addInput(input)
    if session.canAddOutput(output) {
      session.addOutput(output)
      output.setMetadataObjectsDelegate(delegate, queue: .main)
      output.metadataObjectTypes = output.availableMetadataObjectTypes.filter { $0 == .qr }
    }
    session.commitConfiguration()
    queue.async { [session] in session.startRunning() }
  }

  func stop() {
    queue.async { [session] in session.stopRunning() }
  }
}
