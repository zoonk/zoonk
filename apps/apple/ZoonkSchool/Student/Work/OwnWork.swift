import Foundation
import OpenAPIRuntime
import ZoonkSchoolsAPI

typealias WorkToHandIn = SchoolSchemas.SeeHandInOutput
typealias TeachersReply = SchoolSchemas.SeeOwnReplyOutput

/// What a student's page about one thing they were given shows.
enum OwnWork: Hashable, Sendable {
  /// Something to hand in.
  case toHandIn(WorkToHandIn)
  /// A teacher's words about a lesson or practice they did.
  case replied(TeachersReply)

  @MainActor
  static func read(
    _ assignmentID: String, client: SchoolsClient, _ session: AuthenticatedSession?
  ) async throws -> OwnWork {
    let task = try await client.ask(session) {
      try await $0.seeHandIn(body: .json(.init(assignmentId: assignmentID))).ok.body.json.data
    }

    if let task { return .toHandIn(task.value1) }

    let reply = try await client.ask(session) {
      try await $0.seeOwnReply(body: .json(.init(assignmentId: assignmentID))).ok.body.json.data
    }
    return .replied(try (reply?.value1).orNotFound())
  }
}

extension HandInTask {
  init(_ work: WorkToHandIn) {
    self.init(
      state: work.state == .open ? .open : work.state == .handedIn ? .handedIn : .checked,
      files: work.files.map(HandedInFile.init), text: work.text, workID: work.workId,
      asksText: work.accepts.contains(.text), isText: work.readFor != nil,
      isYearOpen: work.isYearOpen)
  }
}

extension HandedInFile {
  init(_ file: SchoolSchemas.WorkFile) {
    let kind: Kind =
      switch file.kind {
      case .photo: .photo
      case .voice: .voice
      case .file, .unrecognized: .file
      }
    self.init(kind: kind, name: file.name)
  }
}

struct LiveHandInAPI: HandInAPI {
  let assignmentID: String
  let client: SchoolsClient
  let cache: SchoolCache
  /// Whoever opened the page.
  let owner: AuthenticatedSession?
  let shown: Resource<OwnWork>

  private func note(as session: AuthenticatedSession, _ change: (inout WorkToHandIn) -> Void) {
    shown.note(as: session) { now in
      guard case .toHandIn(var work) = now else { return }
      change(&work)
      now = .toHandIn(work)
    }
  }

  func keepDraft(_ draft: UnsavedText, pasted: Bool) async throws -> String {
    do {
      return try await cache.changed(as: owner) { session in
        let kept = try await client.change(session) {
          try await $0.keepDraft(
            headers: .init(idempotencyKey: $1),
            body: .json(
              .init(
                assignmentId: assignmentID, over: draft.over, pasted: pasted, text: draft.text))
          ).ok.body.json.data.text
        }
        let text = kept ?? draft.text
        note(as: session) { $0.text = text }
        return text
      }
    } catch let refusal as SchoolRefusal where refusal.now != nil {
      let now = try JSONDecoder().decode(
        WorkToHandIn.self, from: JSONEncoder().encode(refusal.now))
      if let owner { shown.note(as: owner) { $0 = .toHandIn(now) } }
      throw HandedInElsewhere(HandInTask(now))
    }
  }

  func send(_ file: FileToSend) async throws -> (files: [HandedInFile], workID: String) {
    try await cache.changed(as: owner) { session in
      let sent = try await client.change(session) { client, _ in
        try await client.sendWorkFile(
          body: .multipartForm([
            .input(.init(payload: .init(body: .init(assignmentId: assignmentID)))),
            .file(.init(payload: .init(body: .init(file.data)), filename: file.name)),
          ])
        ).ok.body.json.data
      }
      note(as: session) { ($0.files, $0.workId) = (sent.files, sent.workId) }
      return (sent.files.map(HandedInFile.init), sent.workId)
    }
  }

  func remove(_ name: String) async throws -> [HandedInFile] {
    try await cache.changed(as: owner) { session in
      let files = try await client.change(session) {
        try await $0.removeWorkFile(
          headers: .init(idempotencyKey: $1),
          body: .json(.init(assignmentId: assignmentID, name: name))
        ).ok.body.json.data.files
      }
      note(as: session) { $0.files = files }
      return files.map(HandedInFile.init)
    }
  }

  func handIn(_ draft: UnsavedText, asksText: Bool, pasted: Bool) async throws {
    let text = asksText ? draft.text : nil

    try await cache.changed(as: owner, invalidating: .ownWork) { session in
      _ = try await client.change(session) {
        try await $0.handIn(
          headers: .init(idempotencyKey: $1),
          body: .json(
            .init(assignmentId: assignmentID, over: draft.over, pasted: pasted, text: text))
        ).ok
      }
      note(as: session) { ($0.state, $0.text) = (.handedIn, text ?? $0.text) }
    }
  }

  func takeBack(_ workID: String) async throws {
    try await cache.changed(as: owner, invalidating: .ownWork) { session in
      _ = try await client.change(session) {
        try await $0.takeBackHandIn(
          headers: .init(idempotencyKey: $1), body: .json(.init(workId: workID))
        ).ok
      }
      note(as: session) { $0.state = .open }
    }
  }

  func readPage(_ name: String, in workID: String) async throws -> String? {
    try await cache.changed(as: owner) { session in
      try await client.ask(session) {
        try await $0.readPhotoText(body: .json(.init(name: name, workId: workID)))
          .ok.body.json.data.text
      }
    }
  }
}
