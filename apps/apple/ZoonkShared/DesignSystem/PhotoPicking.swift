import CoreTransferable
import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// A photo from the library, the camera or a drop, as the uploads route reads one.
struct PickedImage: Transferable {
  /// The library's own name for it, without its extension, where it gives one.
  var name = ""
  let image: UIImage

  static var transferRepresentation: some TransferRepresentation {
    FileRepresentation(importedContentType: .image) { received in
      let data = try Data(contentsOf: received.file)

      guard let image = UIImage(data: data) else {
        throw CocoaError(.fileReadCorruptFile)
      }

      return PickedImage(
        name: received.file.deletingPathExtension().lastPathComponent, image: image)
    }
  }
}

/// The system camera, for a photo of notes or a page.
struct CameraPicker: UIViewControllerRepresentable {
  let onTaken: (UIImage) -> Void

  @Environment(\.dismiss) private var dismiss

  func makeUIViewController(context: Context) -> UIImagePickerController {
    let picker = UIImagePickerController()
    picker.sourceType = .camera
    picker.delegate = context.coordinator
    return picker
  }

  func updateUIViewController(_ picker: UIImagePickerController, context: Context) {}

  func makeCoordinator() -> Coordinator {
    Coordinator(onTaken: onTaken) { dismiss() }
  }

  final class Coordinator: NSObject, UIImagePickerControllerDelegate,
    UINavigationControllerDelegate
  {
    let onTaken: (UIImage) -> Void
    let close: () -> Void

    init(onTaken: @escaping (UIImage) -> Void, close: @escaping () -> Void) {
      self.onTaken = onTaken
      self.close = close
    }

    func imagePickerController(
      _ picker: UIImagePickerController,
      didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
    ) {
      if let image = info[.originalImage] as? UIImage {
        onTaken(image)
      }

      close()
    }

    func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
      close()
    }
  }
}

extension UIImage {
  /// A JPEG at most `longSide` pixels on its long side, small enough to send on a slow connection.
  nonisolated func jpeg(longSide: CGFloat, quality: CGFloat = 0.8) -> Data? {
    let scale = min(1, longSide / max(size.width, size.height, 1))
    return redrawn(to: CGSize(width: size.width * scale, height: size.height * scale))
      .jpegData(compressionQuality: quality)
  }

  /// Drawn upright at `size` points, one pixel each.
  nonisolated func redrawn(to size: CGSize) -> UIImage {
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true

    return UIGraphicsImageRenderer(size: size, format: format).image { _ in
      draw(in: CGRect(origin: .zero, size: size))
    }
  }
}
