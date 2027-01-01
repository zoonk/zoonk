import SwiftUI

struct PageMission: Decodable, Equatable, Sendable {
  struct Step: OmittableAPIContent, Equatable, Sendable {
    let key: PageStep
    let isDone: Bool
  }
  let steps: [Step]
  var done: Int { steps.count(where: \.isDone) }
  var next: PageStep? { steps.first { !$0.isDone }?.key }
}

extension PageStep {
  var name: String {
    switch self {
    case .work:
      String(localized: "Add your work", table: "People", comment: "Add a job to your page.")
    case .photo:
      String(localized: "Add a photo", table: "People", comment: "Put a photo on your page.")
    case .line:
      String(
        localized: "Say what you do", table: "People", comment: "Introduce yourself in a sentence.")
    case .publish: String(localized: "Publish", table: "People")
    }
  }
  var icon: String {
    switch self {
    case .work: "briefcase"
    case .photo: "camera"
    case .line: "pencil.line"
    case .publish: "paperplane"
    }
  }
}

struct PageMissionRow: View {
  @Environment(SessionStore.self) private var session
  @Environment(\.learnMarkSize) private var size
  let mission: PageMission
  let open: () -> Void
  var body: some View {
    Button(action: open) {
      LearnRow(
        title: Text("Your page", tableName: "People"),
        description: mission.next.map { step in
          Text(verbatim: step.name)
        }
      ) {
        MissionsRing(done: mission.done, total: mission.steps.count, lineWidth: size / 16) {
          Group {
            // Initials don't read at this size.
            if session.account?.user.image == nil {
              Image(systemName: "person").resizable().scaledToFit().fontWeight(.medium)
                .foregroundStyle(.mutedForeground).frame(width: size * 0.44, height: size * 0.44)
            } else {
              AccountAvatar(user: session.account?.user, size: size * 0.75)
            }
          }.frame(maxWidth: .infinity, maxHeight: .infinity)
        }.frame(width: size, height: size).accessibilityHidden(true)
      } value: {
        Text("\(mission.done) of \(mission.steps.count)", tableName: "DesignSystem")
      }.disclosureChevron().paddedAsDividedRow()
    }.tint(.primary).padsItselfAsDividedRow()
  }
}

struct PageMissionSheet: View {
  @Environment(LearnStore.self) private var learn
  @Environment(PeopleStore.self) private var people
  @Environment(\.dismiss) private var dismiss
  @State private var request = VisitRequest<Bool>()
  let mission: PageMission
  let open: (PageStep) -> Void
  var body: some View {
    NavigationStack {
      ZoonkList {
        ProgressView(value: Double(mission.done), total: Double(max(mission.steps.count, 1)))
          .listRowSeparator(.hidden)
        ForEach(mission.steps, id: \.key) { step in
          Button {
            open(step.key)
          } label: {
            ListRow(Text(verbatim: step.key.name)) {
              RowSymbol(step.isDone ? "checkmark.circle.fill" : step.key.icon)
            }
          }.tint(step.key == mission.next ? .accentColor : .primary).disabled(
            step.isDone || request.isRunning)
        }
        BusyButton(isBusy: request.isRunning, isRow: true) {
          request.run {
            await people.changePeople([.pageMission]) { client in
              _ = try await client.skipPageMission().noContent
            }
          } then: { saved in
            guard saved == true else { return }
            learn.hidePageMission()
            people.mission.update { _ in PageMission(steps: []) }
            dismiss()
          }
        } label: {
          Text("Skip", tableName: "People", comment: "Dismiss the steps for filling your page.")
            .frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
        }
        if request.outcome == false { PageIssueNote(issue: .failed) }
      }.navigationTitle(Text("Your page", tableName: "People")).toolbarTitleDisplayMode(.inline)
        .sheetClose { dismiss() }
    }.onVisitEnd { request.leave() }
  }
}
