import SwiftUI

struct WritingAnswerScreen: View {
  @Environment(ExamStore.self) private var store
  @Environment(AppRouter.self) private var router
  @Environment(SessionStore.self) private var session
  @Environment(\.dismiss) private var dismiss

  let attemptId: String

  @State private var rewriting = VisitRequest<WritingStart>()
  /// Nil until the learner opens or closes a row: the focus criterion's row is open.
  @State private var openedRows: Set<String>?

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
                  task: answer.writingTask, fallback: answer.writing.title)
                  ?? answer.writing.title, minutes: nil),
              isBusy: false, onContinue: { rewriting.leave() })
          } else {
            page(answer)
          }
        }
      }
      // The answer's steps draw the title themselves, over their dots.
      .taskTitle(nil, name: Text(attempt.value.map(title) ?? ""))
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
    answer.writing.title.isEmpty ? WritingLabels.header : answer.writing.title
  }

  /// The walk opened at its end, with the focus criterion's row open; Back retraces it.
  private func page(_ answer: WritingAttempt) -> some View {
    let walk = WritingWalk(
      grade: answer.grade, prompt: answer.writing, text: answer.text,
      question: answer.question.map { WritingQuestion(context: answer.context, text: $0) },
      goalId: answer.goalId, itemId: answer.itemId, reported: .result,
      opened: Binding {
        openedRows ?? WritingWalk.reopenedRows(answer.grade)
      } set: {
        openedRows = $0
      })
    // An answer with nothing left to work on has nothing to rewrite, unless edits wait for it.
    let rewrite =
      answer.blockId.flatMap { blockId in
        answer.grade.canRewrite(unsent: KeptWriting.edits(after: answer) != nil) ? blockId : nil
      }

    return ResultSteps(
      page: ResultPage(after: 0, into: nil, returned: true), steps: walk.steps(),
      title: title(answer),
      note: answer.blockId.flatMap { _ in note(answer) }
    ) {
      if let rewrite {
        action(answer, blockId: rewrite)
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
        switch start {
        case .ready:
          // In this answer's place, as web's page gives way to the question's.
          router.dismissTask()
          router.open(.essay(blockId: blockId, start: start))
        case .unavailable:
          // Another device rewrote it and had it graded since: that newer answer opens instead.
          guard let newer = store.essay(blockId: blockId).freshValue?.drafts.first,
            newer.attemptId != answer.attemptId
          else { return }

          router.dismissTask()
          router.open(.writingAnswer(attemptId: newer.attemptId))
        default:
          return
        }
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
      KeptWriting.edits(after: answer)?.over == answer.attemptId ? .editsKeptForRewrite : nil
    }
  }
}
