import Foundation

/// What a student wrote and the school doesn't have yet, sealed on the device and theirs alone.
@MainActor
struct OwnDrafts {
  let kept: KeptThings
  let sessions: SchoolSessions

  func draft(_ name: String) -> any DraftKeeping {
    guard let owner = sessions.current?.ownerID else { return NoDraft() }
    return OwnDraft(kept: kept, sessions: sessions, owner: owner, name: "draft:\(owner):\(name)")
  }
}

private struct OwnDraft: DraftKeeping {
  let kept: KeptThings
  let sessions: SchoolSessions
  let owner: String
  let name: String

  func read() async -> String? { try? await kept.read(String.self, prefix: name).first }

  /// Their page can still be closing after they logged out, and by then nothing of theirs stays.
  func keep(_ text: String) async {
    guard sessions.here.people.contains(where: { $0.ownerID == owner }) else { return }
    kept.keep(text, as: name, of: owner)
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
