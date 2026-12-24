import Foundation

/// What a student wrote and the school doesn't have yet, sealed on the device and theirs alone.
@MainActor
struct OwnDrafts {
  let kept: KeptThings
  let sessions: SchoolSessions

  func draft(_ name: String) -> any DraftKeeping {
    guard let owner = sessions.current?.ownerID else { return NoDraft() }
    return OwnDraft(kept: kept, owner: owner, name: "draft:\(owner):\(name)")
  }
}

private struct OwnDraft: DraftKeeping {
  let kept: KeptThings
  let owner: String
  let name: String

  func read() async -> String? { try? await kept.read(String.self, prefix: name).first }

  func keep(_ text: String) async {
    kept.keep(text, as: name, of: owner, isUnsent: true)
  }

  func forget() async {
    kept.forget(name)
  }
}

private struct NoDraft: DraftKeeping {
  func read() async -> String? { nil }
  func keep(_ text: String) async {}
  func forget() async {}
}
