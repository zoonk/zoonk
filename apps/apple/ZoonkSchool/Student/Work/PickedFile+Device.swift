import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

extension PickedFile {
  /// Small handwriting stays readable (the web's `shrinkPhoto`).
  private static let longestEdge: CGFloat = 2400
  private static let quality = 0.85

  /// What the school's side keeps of a document (the web's `WORK_DOCUMENTS`), and a photo of a page.
  static let documents: [UTType] =
    [.pdf, .commaSeparatedText, .plainText, .image]
    + ["docx", "odt", "pptx", "xlsx"].compactMap { UTType(filenameExtension: $0) }

  /// Upright, and small enough to send.
  @concurrent
  nonisolated static func photo(_ image: UIImage, named name: String = "") async -> PickedFile {
    let scale = min(1, longestEdge / max(image.size.width, image.size.height, 1))
    let size = CGSize(
      width: (image.size.width * scale).rounded(), height: (image.size.height * scale).rounded())
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true
    let data = UIGraphicsImageRenderer(size: size, format: format)
      .jpegData(withCompressionQuality: quality) { _ in
        image.draw(in: CGRect(origin: .zero, size: size))
      }

    return PickedFile(
      FileToSend(name: name.isEmpty ? "photo.jpg" : "\(name).jpg", type: "image/jpeg", data: data))
  }

  nonisolated static func photo(_ item: PhotosPickerItem) async -> PickedFile {
    guard let picked = try? await item.loadTransferable(type: PickedImage.self) else {
      return .unreadable
    }

    return await photo(picked.image, named: picked.name)
  }

  /// One another app keeps, read only while it's allowed.
  @concurrent
  nonisolated static func document(_ url: URL) async -> PickedFile {
    let isScoped = url.startAccessingSecurityScopedResource()
    defer { if isScoped { url.stopAccessingSecurityScopedResource() } }
    let type = UTType(filenameExtension: url.pathExtension)

    if type?.conforms(to: .image) == true {
      guard let image = UIImage(contentsOfFile: url.path) else { return .unreadable }
      return await photo(image, named: url.deletingPathExtension().lastPathComponent)
    }

    let size = try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize
    if let size, size > mostMegabytes * 1024 * 1024 { return .tooBig }
    guard let data = try? Data(contentsOf: url) else { return .unreadable }

    return PickedFile(
      FileToSend(
        name: url.lastPathComponent, type: type?.preferredMIMEType ?? "application/octet-stream",
        data: data))
  }
}

/// The ways to add a photo, and a document where it takes one: the device's own camera, photos and
/// files.
struct AddFileMenu<Label: View>: View {
  let add: ([@Sendable () async -> PickedFile]) -> Void
  /// Opens one of the ways, which the page above holds.
  @Binding var way: FileWay?
  var takesFiles = false
  @ViewBuilder let label: Label

  var body: some View {
    Menu {
      if UIImagePickerController.isSourceTypeAvailable(.camera) {
        Button {
          way = .camera
        } label: {
          SwiftUI.Label {
            Text("Take Photo", tableName: "Onboarding")
          } icon: {
            Image(systemName: "camera")
          }
        }
      }
      Button {
        way = .photos
      } label: {
        SwiftUI.Label {
          Text("Photo Library", tableName: "Onboarding")
        } icon: {
          Image(systemName: "photo.on.rectangle")
        }
      }
      if takesFiles {
        Button {
          way = .files
        } label: {
          SwiftUI.Label {
            Text("Choose File", tableName: "Onboarding")
          } icon: {
            Image(systemName: "folder")
          }
        }
      }
    } label: {
      label
    }
  }
}

enum FileWay {
  case camera, files, photos
}

extension View {
  /// Presents a file's way in from the page, so a resize that draws its tiles again never closes it.
  func picksFiles(
    _ way: Binding<FileWay?>, add: @escaping ([@Sendable () async -> PickedFile]) -> Void
  ) -> some View {
    modifier(PicksFiles(way: way, add: add))
  }
}

private struct PicksFiles: ViewModifier {
  @Binding var way: FileWay?
  let add: ([@Sendable () async -> PickedFile]) -> Void

  @State private var photos: [PhotosPickerItem] = []

  func body(content: Content) -> some View {
    content
      .fileImporter(
        isPresented: isChoosing(.files), allowedContentTypes: PickedFile.documents,
        allowsMultipleSelection: true
      ) { result in
        if case .success(let urls) = result {
          add(urls.map { url in { await PickedFile.document(url) } })
        }
      }
      .photosPicker(isPresented: isChoosing(.photos), selection: $photos, matching: .images)
      .onChange(of: photos) { _, picked in
        guard !picked.isEmpty else { return }
        photos = []
        add(picked.map { item in { await PickedFile.photo(item) } })
      }
      .fullScreenCover(isPresented: isChoosing(.camera)) {
        CameraPicker { image in
          add([{ await PickedFile.photo(image) }])
        }
        .ignoresSafeArea()
      }
  }

  private func isChoosing(_ one: FileWay) -> Binding<Bool> {
    Binding {
      way == one
    } set: { isOn in
      if !isOn, way == one { way = nil }
    }
  }
}
