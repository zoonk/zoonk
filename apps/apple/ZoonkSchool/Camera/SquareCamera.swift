@preconcurrency import AVFoundation
import SwiftUI

/// The camera, looking for the square on a card. Nothing it sees is kept, drawn or sent.
struct SquareCamera: View {
  @State private var reader: SquareReader

  init(onSquare: @escaping (String) -> Void) {
    _reader = State(initialValue: SquareReader(onSquare: onSquare))
  }

  var body: some View {
    CameraGate(
      off: Text("The camera is off here. Turn it on, or use your class’s code.", tableName: "Enter")
    ) {
      CameraPreview(reader: reader)
        .overlay {
          RoundedRectangle(cornerRadius: 16)
            .strokeBorder(.white.opacity(0.9), lineWidth: 4)
            .padding(56)
            .allowsHitTesting(false)
        }
        .accessibilityElement()
        .accessibilityLabel(Text("What the camera sees", tableName: "Enter"))
    }
    .aspectRatio(1, contentMode: .fit)
    .frame(maxWidth: 384)
    .clipShape(.rect(cornerRadius: 24))
    .frame(maxWidth: .infinity)
  }
}

private final class SquareReader: NSObject, CameraReader, AVCaptureMetadataOutputObjectsDelegate {
  let preset = AVCaptureSession.Preset.high
  private let onSquare: (String) -> Void

  init(onSquare: @escaping (String) -> Void) {
    self.onSquare = onSquare
  }

  func attach(to session: AVCaptureSession) {
    let output = AVCaptureMetadataOutput()
    guard session.canAddOutput(output) else { return }
    session.addOutput(output)
    output.setMetadataObjectsDelegate(self, queue: .main)
    output.metadataObjectTypes = output.availableMetadataObjectTypes.filter { $0 == .qr }
  }

  func metadataOutput(
    _ output: AVCaptureMetadataOutput, didOutput found: [AVMetadataObject],
    from connection: AVCaptureConnection
  ) {
    for case let square as AVMetadataMachineReadableCodeObject in found {
      if let held = square.stringValue { onSquare(held) }
    }
  }
}
