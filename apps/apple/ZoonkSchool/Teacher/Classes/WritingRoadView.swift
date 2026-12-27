import SwiftUI
import ZoonkSchoolCore
import ZoonkSchoolsAPI

/// Each check of how a child writes as a dot on the stages, the first one first. A press opens its page.
struct WritingRoadView: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @ScaledMetric(relativeTo: .body) private var rowHeight = 44.0
  @State private var openID: String?
  @State private var showing = OneChange()

  let road: WritingRoad

  /// What a phone has room for at a finger's width.
  private static let mostChecks = 6

  var body: some View {
    let checks = Array(road.checks.suffix(Self.mostChecks))
    let open = checks.first { $0.workId == openID } ?? checks.last

    Section {
      HStack(alignment: .top, spacing: 16) {
        VStack(alignment: .leading, spacing: 0) {
          ForEach(rows, id: \.key) { stage in
            StageSample(stage: stage)
              .frame(height: rowHeight)
          }
        }
        .fixedSize(horizontal: true, vertical: false)

        chart(checks, open: open)
          .frame(height: rowHeight * CGFloat(rows.count))
      }
      .listRowSeparator(.hidden)
      .listBlock()

      if let open {
        VStack(alignment: .leading, spacing: 12) {
          Text(verbatim: PlanDate.text(open.day, today: road.today))
            .typeStyle(.rowTitle)

          if let photo = open.photo?.value1 {
            StagePhoto(name: photo.name, workID: photo.workId)
          }
        }
        .listRowSeparator(.hidden)
        .listBlock()

        if road.mayShow, open.workId == checks.last?.workId {
          familySwitch(open)
        }
      }
    } header: {
      SectionTitle(
        Text(
          "Writing", tableName: "Teacher",
          comment: "Over how one child has learned to write so far."))
    }
  }

  private var rows: [WritingRoad.StagesPayloadPayload] { road.stages.reversed() }

  private func row(of check: WritingRoad.ChecksPayloadPayload) -> Int {
    rows.firstIndex { $0.key == check.stageKey } ?? 0
  }

  private func label(of check: WritingRoad.ChecksPayloadPayload) -> String {
    let day = PlanDate.text(check.day, today: road.today)
    return "\(day), \(StageSample.name(of: rows[row(of: check)]))"
  }

  private func chart(
    _ checks: [WritingRoad.ChecksPayloadPayload], open: WritingRoad.ChecksPayloadPayload?
  ) -> some View {
    GeometryReader { room in
      let width = room.size.width / CGFloat(max(checks.count, 1))
      let points = checks.enumerated().map { index, check in
        CGPoint(
          x: (CGFloat(index) + 0.5) * width, y: (CGFloat(row(of: check)) + 0.5) * rowHeight)
      }

      Path { path in
        for index in rows.indices {
          let y = (CGFloat(index) + 0.5) * rowHeight
          path.move(to: CGPoint(x: 0, y: y))
          path.addLine(to: CGPoint(x: room.size.width, y: y))
        }
      }
      .stroke(Color(.border), style: StrokeStyle(lineWidth: 1, dash: [3, 3]))

      Path { $0.addLines(points) }
        .stroke(Color(.success), lineWidth: 2)

      ForEach(Array(zip(checks, points)), id: \.0.workId) { check, point in
        Button {
          openID = check.workId
        } label: {
          Circle()
            .fill(Color(.success))
            .frame(width: 16, height: 16)
            .background { Circle().fill(Color(.background)).padding(-4) }
            .overlay {
              if check.workId == open?.workId {
                Circle().strokeBorder(Color(.success), lineWidth: 2).padding(-6)
              }
            }
            .frame(width: 44, height: 44)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(verbatim: label(of: check)))
        .accessibilityAddTraits(check.workId == open?.workId ? .isSelected : [])
        .position(point)
      }
    }
  }

  private func familySwitch(_ check: WritingRoad.ChecksPayloadPayload) -> some View {
    SettingToggle(
      isOn: Binding {
        showing.running == nil ? check.isShown : !check.isShown
      } set: { next in
        showing.run("show", next) {
          await dependencies.teacher.classes.show(
            check.workId, of: road.classSubjectId, isShown: next, key: $0)
        }
      },
      title: Text(
        "Their family can see it", tableName: "Teacher",
        comment:
          "A switch: whether a child's family can see the page they wrote, with what they can do now."
      ),
      description: showing.problem == nil ? nil : Text(NotSavedLine.words))
  }
}

/// A word as a child at this stage writes it, or the stage's name where nobody published one.
private struct StageSample: View {
  let stage: WritingRoad.StagesPayloadPayload

  var body: some View {
    Group {
      if let sample = stage.sample {
        Text(verbatim: sample)
          .font(.custom("ChalkboardSE-Regular", size: 17, relativeTo: .body))
      } else {
        Text(verbatim: Self.name(of: stage)).typeStyle(.body)
      }
    }
    .lineLimit(1)
    .accessibilityHidden(true)
  }

  static func name(of stage: WritingRoad.StagesPayloadPayload) -> String {
    SchoolSubject.name(stage.name.additionalProperties, in: [])
  }
}
