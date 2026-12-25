import Foundation
import Observation

/// What a teacher photographed of the board, on the device until the class is saved, so one with a
/// child in it never leaves.
@MainActor
@Observable
public final class BoardPhotos {
  public struct Photo: Identifiable, Sendable {
    /// The same however often it's sent, so it's one photo.
    public let id = UUID()
    public let file: FileToSend
  }

  public private(set) var photos: [Photo] = []
  /// One couldn't be read, here or at the school.
  public private(set) var isUnusable = false
  private var sent: Set<UUID> = []
  private var goingID: UUID?

  public init() {}

  public var canAdd: Bool { photos.count < PickedFile.mostFiles }

  /// What went out already is taken out where the class was taught, and one on its way may be there
  /// before it could be stopped.
  public func canRemove(_ photo: Photo) -> Bool {
    !sent.contains(photo.id) && photo.id != goingID
  }

  public func add(_ picked: PickedFile) {
    guard case .ready(let file) = picked else {
      isUnusable = true
      return
    }

    isUnusable = false
    if canAdd { photos.append(Photo(file: file)) }
  }

  public func remove(_ photo: Photo) {
    if canRemove(photo) { photos.removeAll { $0.id == photo.id } }
  }

  /// One after another, in the order they were taken. It throws at the first that didn't arrive: one
  /// the school can't use goes, and any other is sent by the next try.
  public func send(_ write: (Photo) async throws -> Void) async throws {
    isUnusable = false
    defer { goingID = nil }

    while let photo = photos.first(where: { !sent.contains($0.id) }) {
      goingID = photo.id

      do {
        try await write(photo)
        sent.insert(photo.id)
      } catch let refusal as SchoolRefusal where !refusal.isForLater {
        photos.removeAll { $0.id == photo.id }
        isUnusable = true
        throw refusal
      }
    }
  }
}
