import PhotosUI
import SwiftUI
import UIKit

/// A photo of notes or a page, shrunk on the device before it's sent: past `longSide` a page reads
/// no better, the upload takes longer and a guest's file has to fit their size bound.
enum PhotoMaterial {
  nonisolated static let longSide: CGFloat = 2_048

  /// A JPEG at most `longSide` on its long side, in a folder of its own, named as the library or
  /// the camera named it.
  nonisolated static func prepare(_ image: UIImage, named name: String) throws -> URL {
    let size = image.size
    let scale = min(1, longSide / max(size.width, size.height, 1))
    let target = CGSize(
      width: (size.width * scale).rounded(), height: (size.height * scale).rounded())

    guard let data = redrawn(image, to: target).jpegData(compressionQuality: 0.8) else {
      throw CocoaError(.fileWriteUnknown)
    }

    let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let file = folder.appending(path: fileName(name))
    try data.write(to: file)
    return file
  }

  /// A name another app gave the photo, as one JPEG's name in a folder of ours: never a path.
  nonisolated static func fileName(_ name: String) -> String {
    let last = name.split(separator: "/").last.map(String.init) ?? ""
    let base = (last as NSString).deletingPathExtension.trimmingCharacters(in: .whitespaces)
    return base.isEmpty || base.allSatisfy({ $0 == "." }) ? "Photo.jpg" : "\(base).jpg"
  }

  /// Drawn upright at `size` points, one pixel each.
  nonisolated private static func redrawn(_ image: UIImage, to size: CGSize) -> UIImage {
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true

    return UIGraphicsImageRenderer(size: size, format: format).image { _ in
      image.draw(in: CGRect(origin: .zero, size: size))
    }
  }
}

/// A photo from the library, as the uploads route reads one once it's shrunk.
struct PickedPhoto: Transferable {
  /// The library's own name for it, where it gives one.
  var name = ""
  let image: UIImage

  static var transferRepresentation: some TransferRepresentation {
    FileRepresentation(importedContentType: .image) { received in
      let data = try Data(contentsOf: received.file)

      guard let image = UIImage(data: data) else {
        throw CocoaError(.fileReadCorruptFile)
      }

      return PickedPhoto(name: received.file.lastPathComponent, image: image)
    }
  }
}

/// The system camera, for a photo of notes or a page.
struct PhotoCamera: UIViewControllerRepresentable {
  let onTaken: (UIImage) -> Void

  @Environment(\.dismiss) private var dismiss

  static var isAvailable: Bool {
    UIImagePickerController.isSourceTypeAvailable(.camera)
  }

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
