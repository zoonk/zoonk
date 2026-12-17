import SwiftUI

struct WritingAnswerScreen: View {
  @Environment(ExamStore.self) private var store
  @Environment(AppRouter.self) private var router
  @Environment(SessionStore.self) private var session
  @Environment(\.dismiss) private var dismiss

  let attemptId: String

  @State private var rewriting = VisitRequest<WritingStart>()
  @State private var openedRows: Set<String> = []

  var body: some View {
    let attempt = store.writingAttempt(id: attemptId)

    NavigationStack {
      Group {
        switch attempt.state {
        case .idle, .loading:
          PageLoading()
        case .empty, .failed(.notFound):
          NotFoundView()
        case .failed:
          PageLoadFailure {
            Label {
              Text("The answer didn’t load", tableName: "Essay", comment: "Loading failed")
            } icon: {
              Image(systemName: "wifi.exclamationmark")
            }
          } retry: {
            await attempt.refresh()
          }
        case .loaded(let answer):
          if case .limitReached = rewriting.outcome {
            WritingRefusedView(
              task: .init(
                title: WritingLabels.taskTitle(
                  unit: answer.writing.unit, task: answer.writingTask,
                  fallback: answer.writing.title) ?? answer.writing.title, minutes: nil),
              isBusy: false, onContinue: { rewriting.leave() })
          } else {
            page(answer)
          }
        }
      }
      .taskTitle(
        isRefused ? nil : Text(attempt.value.map(title) ?? ""),
        name: Text(attempt.value.map(title) ?? "")
      )
      .toolbar(removing: isRefused ? .title : nil)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button(role: .close) { dismiss() }
        }
      }
    }
    .loads(attempt)
    .onVisitEnd { rewriting.leave() }
    .onChange(of: session.authenticatedSession) { rewriting.leave() }
  }

  /// The refusal names the task in its own row, as on the web, so the bar's middle stays empty.
  private var isRefused: Bool {
    if case .limitReached = rewriting.outcome { return true }
    return false
  }

  private func title(_ answer: WritingAttempt) -> String {
    answer.writing.title.isEmpty ? WritingLabels.header(answer.writing.unit) : answer.writing.title
  }

  private func page(_ answer: WritingAttempt) -> some View {
    let note = answer.blockId.flatMap { _ in note(answer) }
    let result = ZoonkList {
      WritingResultSections(
        grade: answer.grade, prompt: answer.writing, text: answer.text,
        question: answer.question.map { WritingQuestion(context: answer.context, text: $0) },
        goalId: answer.goalId, isFresh: false, opened: $openedRows)
    }
    .questionOptions(.written(itemId: answer.itemId, screen: .result))

    return Group {
      // An answer with nothing left to work on has nothing to rewrite, unless edits wait for it.
      if let blockId = answer.blockId,
        WritingNextStep(grade: answer.grade, text: answer.text) != .done
          || KeptWriting.edits(after: answer) != nil
      {
        result.bottomBar(note: note) { action(answer, blockId: blockId) }
      } else {
        result
      }
    }
    .lonePage()
  }

  private func action(_ answer: WritingAttempt, blockId: String) -> some View {
    RewriteButton(
      isBusy: rewriting.isRunning, needsAccount: rewriting.outcome == .signUpRequired
    ) {
      rewriting.run {
        await store.rewrite(answer, blockId: blockId)
      } then: { start in
        guard case .ready = start else { return }

        // In this answer's place, as web's page gives way to the question's.
        router.dismissTask()
        router.open(.essay(blockId: blockId, start: start))
      }
    }
  }

  private func note(_ answer: WritingAttempt) -> BarNote? {
    switch rewriting.outcome {
    case .failed, .unavailable, .writing:
      BarNote(
        LocalizedStringResource(
          "That didn’t go through. Try again in a moment.", table: "Essay",
          comment: "Finishing or rewriting a written task failed"))
    case .signUpRequired:
      .rewriteNeedsAccount
    case .limitReached, .ready, nil:
      KeptWriting.edits(after: answer) == nil ? nil : .editsKeptForRewrite
    }
  }
}
