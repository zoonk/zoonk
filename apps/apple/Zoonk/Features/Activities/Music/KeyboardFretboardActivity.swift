import SwiftUI

extension ActivityRenderer {
  static let keyboardFretboard = ActivityRenderer(
    template: "keyboardFretboard",
    badge: .by { content in
      (try? content.fields(as: KeyboardFretboardFields.self))?.isByEar == true
        ? .earTraining : nil
    }, grade: KeyboardFretboard.grade, canAnswer: \.hasPlayableInstrument,
    explain: { (checked: ActivityChecked, fields: KeyboardFretboardFields) in
      let isInteraction = if case .interaction = checked.content.check { true } else { false }

      guard !checked.isCorrect, !fields.showsPiano, !fields.isMelody,
        isInteraction || fields.isByEar
      else {
        return nil
      }

      return AnyView(
        GuitarMirror(
          pitches: fields.expected,
          spell: KeyboardFretboard.spelling([fields.target, fields.start]), isChecked: true,
          caption: Text(
            "One way to play the answer", tableName: "ActivitiesMusic")))
    },
    canvas: { context, fields in
      KeyboardFretboardCanvas(fields: fields, context: context)
    }
  )
}

/// The answer is the notes pressed, graded by pitch class. With a choice check the instrument is
/// free to explore.
private struct KeyboardFretboardCanvas: View {
  @State private var audio = MusicAudio()
  @State private var cantListen = LessonTodayChoices.standard.isChosenToday(.cantListen)

  let fields: KeyboardFretboardFields
  let context: ActivityCanvasContext

  var body: some View {
    MusicCanvas(audio: audio) {
      if isPickedByEar {
        ByEarChoiceBoard(fields: fields, context: context, audio: audio, cantListen: $cantListen)
      } else if fields.showsPiano {
        PianoBoard(fields: fields, context: context, audio: audio, cantListen: $cantListen)
      } else {
        GuitarOnlyBoard(fields: fields, context: context, audio: audio, cantListen: $cantListen)
      }
    }
    .onChange(of: cantListen) { LessonTodayChoices.standard.setChosenToday(.cantListen, $1) }
    .onChange(of: audio.isUnavailable) { _, isUnavailable in
      if !context.preview, isUnavailable, fields.isByEar, context.phase == .answering, !cantListen {
        announcePolitely(SoundAsText.spoken(fields.target.spelling))
      }
    }
    .onDisappear { audio.close() }
  }

  /// A sound to name by ear from choices needs no instrument, as on main: only the sound.
  private var isPickedByEar: Bool {
    guard !context.preview, fields.isByEar, context.phase != .explore else {
      return false
    }

    if case .choice = context.check { return true }
    return false
  }
}

/// Main's by-ear choice board: the sound to play, and its name at the check in the room its hint
/// had, so the choices under it hold still.
private struct ByEarChoiceBoard: View {
  let fields: KeyboardFretboardFields
  let context: ActivityCanvasContext
  let audio: MusicAudio
  @Binding var cantListen: Bool

  private var isChecked: Bool {
    if case .checked = context.phase { true } else { false }
  }

  var body: some View {
    let readsSound = cantListen || audio.isUnavailable

    VStack(alignment: .leading, spacing: 12) {
      if !cantListen {
        MusicSoundButton(
          title: Text(
            "Play the sound", tableName: "ActivitiesMusic")
        ) {
          audio.play(
            KeyboardFretboard.targetSound(fields.target, byEar: fields.isByEar),
            on: fields.showsPiano ? .piano : .guitar)
        }
      }

      ZStack(alignment: .leading) {
        Group {
          if readsSound {
            Text(
              "The sound plays: \(fields.target.spelling.map(MusicLabels.display).joined(separator: ", "))",
              tableName: "ActivitiesMusic"
            )
            .accessibilityLabel(SoundAsText.spoken(fields.target.spelling))
          } else {
            Text(
              "Play the sound, then pick.", tableName: "ActivitiesMusic"
            )
            .foregroundStyle(.mutedForeground)
          }
        }
        .typeStyle(.body)
        .opacity(isChecked ? 0 : 1)
        .accessibilityHidden(isChecked)

        Text(targetName)
          .typeStyle(.section)
          .opacity(isChecked ? 1 : 0)
          .accessibilityHidden(!isChecked)
      }

      if cantListen || !audio.isUnavailable {
        CantListenButton(cantListen: cantListen) {
          cantListen.toggle()

          if cantListen {
            announcePolitely(SoundAsText.spoken(fields.target.spelling))
          }
        }
        .disabled(isChecked)
      }
    }
  }

  private var targetName: String {
    switch fields.target {
    case .chord(let root, let quality):
      MusicLabels.chord(root: root, quality: quality)
    case .notes(let notes):
      String(
        localized: "\(notes.count) notes", table: "ActivitiesMusic",
        comment: "How many notes the target has, like “2 notes”")
    }
  }
}

private struct KeyboardFretboardState {
  let fields: KeyboardFretboardFields
  let context: ActivityCanvasContext

  var isInteraction: Bool {
    if case .interaction = context.check { true } else { false }
  }

  var isChecked: Bool {
    if case .checked = context.phase { true } else { false }
  }

  private var revealsTarget: Bool {
    context.phase != .explore && (isInteraction ? !fields.isMelody : fields.isByEar)
  }

  var showsAnswer: Bool {
    isChecked && revealsTarget
  }

  /// The target the check reveals, or the learner's own notes where nothing is revealed.
  func revealed(pressed: [Int]) -> [Int] {
    revealsTarget ? fields.expected : pressed
  }

  func heading(shown: [Int], isAnswering: Bool) -> NoteTarget? {
    if fields.isByEar, isAnswering { return nil }
    if fields.isMelody, isInteraction, context.phase != .explore { return nil }
    let isBuilding = isAnswering && isInteraction
    if !isBuilding, shown == fields.expected { return fields.target }
    if let start = fields.start, shown == start.pitches { return start }
    return nil
  }

  var spell: (Int) -> String {
    KeyboardFretboard.spelling([fields.target, fields.start])
  }

  var initialPitches: [Int] {
    if context.preview { return fields.start?.pitches ?? [] }
    return KeyboardFretboard.initialPitches(
      answer: context.answer, fields: fields, isInteraction: isInteraction, phase: context.phase)
  }
}

private struct PianoBoard: View {
  @ActivityState private var pressed: [Int]
  @Binding var cantListen: Bool

  let fields: KeyboardFretboardFields
  let context: ActivityCanvasContext
  let audio: MusicAudio

  init(
    fields: KeyboardFretboardFields, context: ActivityCanvasContext, audio: MusicAudio,
    cantListen: Binding<Bool>
  ) {
    self.fields = fields
    self.context = context
    self.audio = audio
    _cantListen = cantListen
    _pressed = ActivityState(
      wrappedValue: KeyboardFretboardState(fields: fields, context: context).initialPitches,
      "pressed")
  }

  var body: some View {
    let state = KeyboardFretboardState(fields: fields, context: context)
    let spell = state.spell
    let revealed = state.revealed(pressed: pressed)
    let shown = state.isChecked ? revealed : pressed
    let marks =
      state.showsAnswer
      ? KeyboardFretboard.checkedMarks(
        expected: shown, pressed: state.isInteraction ? pressed : shown)
      : KeyboardFretboard.answeringMarks(pressed: pressed, start: fields.start?.pitches ?? [])

    if !context.preview {
      KeyboardFretboardHeader(
        fields: fields, phase: context.phase, isInteraction: state.isInteraction,
        answering: NoteReadout(
          heading: state.heading(shown: pressed, isAnswering: true), notes: pressed.map(spell)),
        revealed: NoteReadout(
          heading: state.heading(shown: revealed, isAnswering: false), notes: revealed.map(spell)),
        onPlayTarget: cantListen ? nil : { playTarget() },
        onUndo: {
          audio.stop()
          update(Array(pressed.dropLast()))
        },
        onHear: {
          if fields.isMelody {
            audio.stop()
            let sounds =
              context.phase == .explore && shown == fields.expected
              ? KeyboardFretboard.targetSound(fields.target, byEar: fields.isByEar)
              : KeyboardFretboard.melody(shown.map { KeyboardFretboard.keyboardFrom + $0 })
            audio.play(sounds, on: .piano)
          } else {
            audio.play(
              MusicSound.together(
                shown.map { KeyboardFretboard.keyboardFrom + $0 }, gap: KeyboardFretboard.chordGap),
              on: .piano)
          }
        })
    }

    PianoKeyboard(
      from: KeyboardFretboard.keyboardFrom, to: KeyboardFretboard.keyboardTo,
      label: state.isChecked
        ? pressedSummary(spell: spell) : String(localized: "Piano keys", table: "ActivitiesMusic"),
      marks: marks, nameOf: { MusicLabels.display(spell($0)) },
      spokenNameOf: { MusicLabels.spoken(spell($0)) },
      isPressed: { !fields.isMelody && pressed.contains($0 % MusicNotes.octave) },
      onPress: state.isChecked ? nil : { press($0) })

    // Checked, the sound's words keep their room, so the name landing in the header moves nothing.
    if !context.preview, fields.isByEar, context.phase != .explore {
      SoundAsText(
        cantListen: $cantListen, isAnswering: context.phase == .answering || state.isChecked,
        notes: fields.target.spelling, isSoundUnavailable: audio.isUnavailable
      )
      .opacity(state.isChecked ? 0 : 1)
      .disabled(state.isChecked)
      .accessibilityHidden(state.isChecked)
    }

    if fields.showsGuitar {
      GuitarMirror(
        pitches: fields.isMelody ? Array(shown.suffix(1)) : shown, spell: spell,
        isChecked: state.showsAnswer)
    }
  }

  /// Checked, the keys can't be pressed, so VoiceOver reads the notes the learner pressed, as main
  /// does.
  private func pressedSummary(spell: (Int) -> String) -> String {
    let notes = MusicLabels.spokenList(pressed.map(spell))

    return String(
      localized: "A piano keyboard from C to B. Pressed: \(notes).", table: "ActivitiesMusic",
      comment: "What a checked piano reads to VoiceOver: the notes the learner pressed")
  }

  private func playTarget() {
    audio.stop()
    audio.play(KeyboardFretboard.targetSound(fields.target, byEar: fields.isByEar), on: .piano)
  }

  private func press(_ midi: Int) {
    guard !fields.isMelody || pressed.count < KeyboardFretboard.maximumNotes else { return }
    let pitch = midi % MusicNotes.octave
    let next = fields.isMelody ? pressed + [pitch] : KeyboardFretboard.toggle(pressed, pitch)
    update(next)
    if fields.isMelody { audio.stop() }

    if next.contains(pitch) {
      audio.play([MusicSound(at: 0, midi: midi)], on: .piano)
    } else {
      audio.stop()
    }

  }

  private func update(_ next: [Int]) {
    pressed = next
    if KeyboardFretboardState(fields: fields, context: context).isInteraction {
      context.setAnswer(next.isEmpty ? nil : .notes(KeyboardFretboard.notes(of: next)))
    }
  }
}

private struct GuitarOnlyBoard: View {
  @ActivityState private var melody: [Int]
  @ActivityState private var voicing: GuitarVoicing
  @ActivityState private var firstFret: Int
  @Binding var cantListen: Bool

  let fields: KeyboardFretboardFields
  let context: ActivityCanvasContext
  let audio: MusicAudio

  init(
    fields: KeyboardFretboardFields, context: ActivityCanvasContext, audio: MusicAudio,
    cantListen: Binding<Bool>
  ) {
    self.fields = fields
    self.context = context
    self.audio = audio
    _cantListen = cantListen

    let initial = KeyboardFretboardState(fields: fields, context: context).initialPitches
    let source = context.phase == .explore ? fields.target : (fields.start ?? fields.target)
    let notes: [String]
    if let saved = context.answer?.notes {
      notes = saved
    } else if case .notes(let names) = source, !initial.isEmpty {
      notes = names
    } else {
      notes = KeyboardFretboard.notes(of: initial)
    }
    let melody = notes.compactMap { MusicNotes.noteToMidi($0) }
    _melody = ActivityState(wrappedValue: melody, "melody")
    let voicing =
      fields.isMelody && context.answer?.notes != nil
      ? Self.lastFret(melody)
      : (KeyboardFretboard.voicing(for: initial, single: notes.first)
        ?? (fields.isMelody ? Self.lastFret(melody) : Guitar.unplayed))
    _voicing = ActivityState(wrappedValue: voicing, "voicing")
    _firstFret = ActivityState(
      wrappedValue: KeyboardFretboard.fretWindowStart(voicing), "firstFret")
  }

  private static func lastFret(_ midis: [Int]) -> GuitarVoicing {
    guard let last = midis.last else { return Guitar.unplayed }
    return KeyboardFretboard.voicing(
      for: [last % MusicNotes.octave], single: MusicNotes.midiToNote(last)) ?? Guitar.unplayed
  }

  var body: some View {
    let state = KeyboardFretboardState(fields: fields, context: context)
    let spell = state.spell
    let played =
      fields.isMelody
      ? melody.map { $0 % MusicNotes.octave } : KeyboardFretboard.pitches(of: voicing)

    if !context.preview {
      KeyboardFretboardHeader(
        fields: fields, phase: context.phase, isInteraction: state.isInteraction,
        answering: NoteReadout(
          heading: state.heading(shown: played, isAnswering: true), notes: played.map(spell)),
        revealed: NoteReadout(
          heading: state.heading(shown: played, isAnswering: false), notes: played.map(spell)),
        onPlayTarget: cantListen ? nil : { playTarget() },
        onUndo: {
          let next = Array(melody.dropLast())
          voicing = Self.lastFret(next)
          firstFret = KeyboardFretboard.fretWindowStart(voicing)
          update(next)
        },
        onHear: {
          if fields.isMelody {
            if context.phase == .explore && played == fields.expected {
              playTarget()
            } else {
              audio.stop()
              audio.play(KeyboardFretboard.melody(melody), on: .guitar)
            }
          } else {
            audio.play(
              MusicSound.together(
                KeyboardFretboard.midis(of: voicing), gap: KeyboardFretboard.strumGap),
              on: .guitar)
          }
        })
    }

    GuitarFretboard(
      firstFret: firstFret, voicing: voicing, markOf: { markOf(string: $0, state: state) },
      nameOf: { MusicLabels.display(spell($0)) },
      onChange: { change(string: $0, fret: $1) }, isLocked: state.isChecked,
      isMelody: fields.isMelody
    )
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text(
        "Guitar strings", tableName: "ActivitiesMusic"
      ))

    // Checked, the sound's words keep their room, so the name landing in the header moves nothing.
    if !context.preview, fields.isByEar, context.phase != .explore {
      SoundAsText(
        cantListen: $cantListen, isAnswering: context.phase == .answering || state.isChecked,
        notes: fields.target.spelling, isSoundUnavailable: audio.isUnavailable
      )
      .opacity(state.isChecked ? 0 : 1)
      .disabled(state.isChecked)
      .accessibilityHidden(state.isChecked)
    }

    // Checked, the neck stays as played, its window locked.
    HStack {
      Button {
        firstFret -= 1
      } label: {
        Label {
          Text(
            "Lower frets", tableName: "ActivitiesMusic")
        } icon: {
          Image(systemName: "chevron.left")
        }
        .labelStyle(.iconOnly)
      }
      .disabled(firstFret <= 1)

      Spacer()

      Text(fretWindow)
        .typeStyle(.data)
        .foregroundStyle(.mutedForeground)

      Spacer()

      Button {
        firstFret += 1
      } label: {
        Label {
          Text(
            "Higher frets", tableName: "ActivitiesMusic")
        } icon: {
          Image(systemName: "chevron.right")
        }
        .labelStyle(.iconOnly)
      }
      .disabled(firstFret >= Guitar.highestWindow)
    }
    .buttonStyle(.outline.icon)
    .controlSize(.large)
    .disabled(state.isChecked)
    .announcesStatus(fretWindow)
  }

  private var fretWindow: String {
    String(
      localized: "Frets \(firstFret) to \(firstFret + Guitar.fretboardSpan - 1)",
      table: "ActivitiesMusic", locale: .appLanguage)
  }

  private func markOf(string: Int, state: KeyboardFretboardState) -> NoteMarkKind {
    guard state.showsAnswer, state.isInteraction, let fret = voicing[string] else {
      return .new
    }

    let pitch = Guitar.noteMidi(string: string, fret: fret) % MusicNotes.octave
    return fields.expected.contains(pitch) ? .correct : .wrong
  }

  private func playTarget() {
    audio.stop()
    audio.play(KeyboardFretboard.targetSound(fields.target, byEar: fields.isByEar), on: .guitar)
  }

  private func update(_ next: [Int]) {
    audio.stop()
    melody = next
    if KeyboardFretboardState(fields: fields, context: context).isInteraction {
      context.setAnswer(next.isEmpty ? nil : .notes(next.map(MusicNotes.midiToNote)))
    }
  }

  private func change(string: Int, fret: Int?) {
    guard !KeyboardFretboardState(fields: fields, context: context).isChecked else {
      return
    }

    if fields.isMelody {
      guard let fret, melody.count < KeyboardFretboard.maximumNotes else { return }
      let midi = Guitar.noteMidi(string: string, fret: fret)
      voicing = Guitar.unplayed
      voicing[string] = fret
      update(melody + [midi])
      audio.play([MusicSound(at: 0, midi: midi)], on: .guitar)
      return
    }

    var next = voicing
    next[string] = fret
    voicing = next

    if let fret {
      audio.play(
        [MusicSound(at: 0, midi: Guitar.noteMidi(string: string, fret: fret))], on: .guitar)
    }

    if KeyboardFretboardState(fields: fields, context: context).isInteraction {
      let midis = KeyboardFretboard.midis(of: next)
      context.setAnswer(midis.isEmpty ? nil : .notes(midis.map(MusicNotes.midiToNote)))
    }
  }
}

/// What a header names and the notes under that name.
private struct NoteReadout {
  let heading: NoteTarget?
  let notes: [String]
}

/// Found by ear, the target isn't named until it's answered. The readout the check reveals holds
/// its room while the learner answers, and theirs holds it after, so the check moves nothing.
private struct KeyboardFretboardHeader: View {
  let fields: KeyboardFretboardFields
  let phase: ActivityPhase
  let isInteraction: Bool
  let answering: NoteReadout
  let revealed: NoteReadout
  /// Nil while the learner can't listen: the sound's notes show as text instead.
  let onPlayTarget: (() -> Void)?
  let onUndo: () -> Void
  let onHear: () -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      titles
      FlowLayout(spacing: 8) { buttons }
    }
    .announcesStatus(spokenNotes)
  }

  private var isAnswering: Bool {
    phase == .answering
  }

  private var current: NoteReadout {
    isAnswering ? answering : revealed
  }

  private var notes: [String] {
    current.notes
  }

  private var titles: some View {
    ZStack(alignment: .topLeading) {
      if phase != .explore {
        readout(answering)
          .opacity(isAnswering ? 1 : 0)
          .accessibilityHidden(!isAnswering)
      }

      readout(revealed)
        .opacity(isAnswering ? 0 : 1)
        .accessibilityHidden(isAnswering)
    }
  }

  private func readout(_ readout: NoteReadout) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      title(readout.heading)
        .typeStyle(.body.weight(.semibold))

      Text(noteLine(readout.notes))
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
        .accessibilityLabel(Text(spoken(readout.notes)))
    }
    .fixedSize(horizontal: false, vertical: true)
  }

  private func noteLine(_ notes: [String]) -> AttributedString {
    guard !notes.isEmpty else { return AttributedString(noNotes) }
    let expected =
      isChecked && isInteraction && fields.isMelody ? fields.expected : nil
    var line = AttributedString()
    for (index, note) in notes.enumerated() {
      if index > 0 { line.append(AttributedString(", ")) }
      var part = AttributedString(MusicLabels.display(note))
      if let expected,
        !expected.indices.contains(index) || expected[index] != MusicNotes.pitchClass(note)
      {
        part.foregroundColor = .destructiveText
        part.underlineStyle = .single
      }
      line.append(part)
    }
    return line
  }

  private var spokenNotes: String {
    spoken(notes)
  }

  private func spoken(_ notes: [String]) -> String {
    notes.isEmpty
      ? noNotes
      : String(
        localized: "On the keys: \(notes.map(MusicLabels.spoken).joined(separator: ", "))",
        table: "ActivitiesMusic")
  }

  /// A sound found by ear, until the explore: there are two sounds to hear, so each button names
  /// its own, and the check keeps both labels so the buttons hold still.
  private var asksByEar: Bool {
    fields.isByEar && phase != .explore
  }

  private var isChecked: Bool {
    if case .checked = phase { true } else { false }
  }

  @ViewBuilder
  private var buttons: some View {
    if asksByEar, let onPlayTarget {
      MusicSoundButton(
        title: Text(
          "Play the sound", tableName: "ActivitiesMusic"),
        action: onPlayTarget)
    }

    MusicSoundButton(
      title: asksByEar
        ? Text("Hear your notes", tableName: "ActivitiesMusic")
        : Text("Play the sound", tableName: "ActivitiesMusic"),
      isDisabled: notes.isEmpty || (asksByEar && isChecked && !fields.isMelody),
      action: onHear)

    if fields.isMelody {
      Button(action: onUndo) {
        Label {
          Text("Undo", tableName: "Activities")
        } icon: {
          Image(systemName: "arrow.uturn.backward")
        }
        .labelStyle(.iconOnly)
      }
      .buttonStyle(.outline.icon)
      .disabled(notes.isEmpty || isChecked)
      .opacity(isChecked ? 0 : 1)
      .accessibilityHidden(isChecked)
    }
  }

  private var noNotes: String {
    String(
      localized: "No notes yet", table: "ActivitiesMusic")
  }

  private func title(_ heading: NoteTarget?) -> Text {
    guard let heading else {
      return Text("Your notes", tableName: "ActivitiesMusic")
    }

    switch heading {
    case .chord(let root, let quality):
      return Text(MusicLabels.chord(root: root, quality: quality))
    case .notes(let notes):
      return Text(
        "\(notes.count) notes", tableName: "ActivitiesMusic",
        comment: "How many notes the target has, like “2 notes”")
    }
  }
}

/// A by-ear sound's notes in the order it plays them, for a learner who can't listen, and at once
/// when the sound can't play. "I can't listen now" holds for the rest of the day, as on main.
private struct SoundAsText: View {
  /// VoiceOver hears the notes as they appear, since focus stays on the button that showed them.
  static func spoken(_ notes: [String]) -> String {
    String(
      localized:
        "The sound plays: \(notes.map(MusicLabels.spoken).joined(separator: ", "))",
      table: "ActivitiesMusic"
    )
  }

  @Binding var cantListen: Bool

  let isAnswering: Bool
  let notes: [String]
  let isSoundUnavailable: Bool

  var body: some View {
    if cantListen || isSoundUnavailable {
      Text(
        "The sound plays: \(notes.map(MusicLabels.display).joined(separator: ", "))",
        tableName: "ActivitiesMusic"
      )
      .typeStyle(.body)
      .accessibilityLabel(Self.spoken(notes))
    }

    if isAnswering, cantListen || !isSoundUnavailable {
      CantListenButton(cantListen: cantListen) {
        cantListen.toggle()

        if cantListen {
          announcePolitely(Self.spoken(notes))
        }
      }
    }
  }
}

private struct GuitarMirror: View {
  let pitches: [Int]
  let spell: (Int) -> String
  let isChecked: Bool
  var caption: Text?

  var body: some View {
    if !pitches.isEmpty {
      let voicing = KeyboardFretboard.voicing(for: pitches)

      VStack(alignment: .leading, spacing: 8) {
        Divider()

        (caption ?? defaultCaption)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)

        if let voicing {
          GuitarFretboard(
            firstFret: KeyboardFretboard.fretWindowStart(voicing), voicing: voicing,
            markOf: { _ in isChecked ? .correct : .new },
            nameOf: { MusicLabels.display(spell($0)) })
        } else {
          Text(
            "These notes don’t fit in one hand shape on the guitar.", tableName: "ActivitiesMusic"
          )
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        }
      }
    }
  }

  private var defaultCaption: Text {
    MusicNotes.nameChord(pitches) == nil
      ? Text(
        "Same notes on guitar", tableName: "ActivitiesMusic")
      : Text(
        "Same chord on guitar", tableName: "ActivitiesMusic")
  }
}
