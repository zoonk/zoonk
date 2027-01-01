import SwiftUI

extension PlanContext {
  var chaptersTitle: LocalizedStringResource {
    goal.kind == .language
      ? LocalizedStringResource(
        "Units", table: "Plan",
        comment: "[course-units] The units of a language plan, listed in a sheet.")
      : LocalizedStringResource(
        "Chapters", table: "Plan", comment: "[course-chapters] Opens the chapters of the plan")
  }
}

struct PlanToolbar: ViewModifier {
  @Environment(LearnStore.self) private var home
  @Environment(PlanStore.self) private var store
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner

  @State private var reporting: FeedbackContext?

  let context: PlanContext

  func body(content: Content) -> some View {
    content
      .taskAction(isShown: context.plan.state != .finished) {
        Button {
          context.adjust(.top)
        } label: {
          Label {
            Text(
              "Adjust plan", tableName: "Plan", comment: "Opens the plan's settings to change them")
          } icon: {
            Image(systemName: "slider.horizontal.3")
          }
        }
      }
      .modifier(GoalOptionsToolbar(goal: context.goal) { planItems })
      .reportProblemSheet($reporting)
      .loads(home.learn, refreshable: false)
  }

  @ViewBuilder
  private var planItems: some View {
    Section {
      if context.goal.status == .active, let view = home.view, view.goal.id == context.goal.id {
        Button {
          context.show(.week(view.week))
        } label: {
          Label {
            Text("This week", tableName: "Home", comment: "The week's header")
          } icon: {
            Image(systemName: "calendar")
          }
        }
      }

      if context.goal.kind == .exam {
        Button {
          router.open(.exam())
        } label: {
          Label {
            Text(AppTab.exam.title)
          } icon: {
            Image(systemName: "graduationcap")
          }
        }
      }

      if let course = context.plan.libraryCourse {
        Button {
          router.open(.course(courseId: course.courseId, title: course.title))
        } label: {
          Label {
            Text(
              "See the full course", tableName: "Plan",
              comment: "Opens the Library course the plan is built from")
          } icon: {
            Image(systemName: "books.vertical")
          }
        }
      }

      if !context.plan.stages.isEmpty {
        Button {
          context.show(.chapters)
        } label: {
          Label {
            Text(context.chaptersTitle)
          } icon: {
            Image(systemName: "book")
          }
        }
      }
      if context.plan.examDate != nil {
        Button {
          context.show(.examDate)
        } label: {
          Label {
            Text("Exam date", tableName: "Plan")
          } icon: {
            Image(systemName: "calendar")
          }
        }
      }
      if !context.plan.skipped.rows.isEmpty {
        Button {
          context.show(.skipped)
        } label: {
          Label {
            Text(PlanSkippedSheet.title)
          } icon: {
            Image(systemName: "arrow.counterclockwise")
          }
        }
      }
      if let test = PlanTestRow(goalId: context.goal.id, plan: context.plan) {
        test.menuItem
      }
      if let earned = store.planEnd(goalId: context.goal.id).value?.certificates?.earned {
        PlanCertificatesButton(context: context, earned: earned)
      }
    }

    Section {
      if context.plan.shareable != false {
        ShareLink(item: shareURL, preview: SharePreview(link: context.goal.displayName)) {
          Label {
            Text("Share the plan", tableName: "Plan", comment: "Shares a link to the plan")
          } icon: {
            Image(systemName: "square.and.arrow.up")
          }
        }
      }

      Button {
        router.select(.buddy)
      } label: {
        Label {
          Text(
            "Ask \(learner.buddyDisplayName)", tableName: "Plan",
            comment: "[buddy] Opens the chat with the learner's buddy")
        } icon: {
          Image(systemName: "questionmark.bubble")
        }
      }

      ReportProblemItem {
        reporting = FeedbackContext(contentID: context.plan.planId, contentKind: .plan)
      }
    }
  }

  private var shareURL: URL {
    URL(string: "https://www.zoonk.com/plan-link/\(context.plan.planId)")!
  }
}
