@preconcurrency import AVFoundation
import SwiftUI

/// What reads a camera's pictures. None is kept or sent by being read.
protocol CameraReader: AnyObject {
  var preset: AVCaptureSession.Preset { get }
  /// Adds its output to a session being set up.
  func attach(to session: AVCaptureSession)
}

/// What the back camera sees, filling its room, the right way up as an iPad turns, with `reader` reading
/// it. The screen stays on meanwhile.
struct CameraPreview: UIViewRepresentable {
  let reader: any CameraReader

  func makeUIView(context: Context) -> CameraPreviewView { CameraPreviewView(reader: reader) }
  func updateUIView(_ view: CameraPreviewView, context: Context) {}
  static func dismantleUIView(_ view: CameraPreviewView, coordinator: ()) { view.stop() }
}

final class CameraPreviewView: UIView {
  override static var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }

  private let camera = CameraSession()
  private let reader: any CameraReader

  init(reader: any CameraReader) {
    self.reader = reader
    super.init(frame: .zero)

    if let preview = layer as? AVCaptureVideoPreviewLayer {
      preview.session = camera.session
      preview.videoGravity = .resizeAspectFill
    }

    camera.start(reader)
    UIApplication.shared.isIdleTimerDisabled = true
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { fatalError("Only made in code") }

  func stop() {
    camera.stop()
    UIApplication.shared.isIdleTimerDisabled = false
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    guard let turn = window?.windowScene?.effectiveGeometry.interfaceOrientation else { return }
    let angle: CGFloat =
      switch turn {
      case .landscapeLeft: 180
      case .landscapeRight: 0
      case .portraitUpsideDown: 270
      default: 90
      }
    let shown = (layer as? AVCaptureVideoPreviewLayer)?.connection
    let read = camera.session.outputs.compactMap { $0.connection(with: .video) }

    for connection in [shown].compactMap(\.self) + read
    where connection.isVideoRotationAngleSupported(angle) {
      connection.videoRotationAngle = angle
    }
  }
}

/// Starting and stopping a camera waits for it, so it happens off the main thread.
private final class CameraSession: @unchecked Sendable {
  let session = AVCaptureSession()
  private let queue = DispatchQueue(label: "com.zoonk.schools.camera")

  func start(_ reader: any CameraReader) {
    guard let camera = AVCaptureDevice.default(for: .video),
      let input = try? AVCaptureDeviceInput(device: camera), session.canAddInput(input)
    else {
      return
    }

    session.beginConfiguration()
    if session.canSetSessionPreset(reader.preset) { session.sessionPreset = reader.preset }
    session.addInput(input)
    reader.attach(to: session)
    session.commitConfiguration()
    queue.async { [session] in session.startRunning() }
  }

  func stop() {
    queue.async { [session] in session.stopRunning() }
  }
}
