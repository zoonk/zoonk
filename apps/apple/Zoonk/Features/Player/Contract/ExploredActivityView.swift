import SwiftUI

/// An explored activity drawn with the lessons' own renderers: an explanation's model, a screen in
/// another form, a buddy drawing. What the learner moves lives in the `ActivityWork` around it.
struct ExploredActivityView: View {
  @Environment(\.activityRenderers) private var activityRenderers

  let explore: ActivityExploreContent

  var body: some View {
    if let renderer = activityRenderers.renderer(for: explore.template) {
      renderer.canvas(
        ActivityCanvasContext(
          template: explore.template, payload: explore.payload, check: nil, phase: .explore,
          answer: nil, setAnswer: { _ in }, complete: { _ in }, data: explore.data,
          baseMap: explore.baseMap, codeLanguage: explore.codeLanguage))
    }
  }
}
