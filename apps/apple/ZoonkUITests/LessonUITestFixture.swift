import Foundation

/// A lesson of one question of each kind that takes a tap, for `-ZOONK_DEBUG_LESSON`. `audio` is what
/// each word plays as it's tapped.
func lessonUITestJSON(audio: URL) -> String {
  let words = ["gate", "door", "key", "road"]
  let translations = words.map {
    #"{"id":"\#($0)","word":"\#($0)","audioUrl":"\#(audio.absoluteString)","romanization":null}"#
  }.joined(separator: ",")
  let tiles = ["ticket", "A", "please", "door"].map {
    #"{"word":"\#($0)","audioUrl":null,"romanization":null,"translation":null}"#
  }.joined(separator: ",")
  let noOptions =
    #""fillBlankOptions":[],"matchColumnsRightItems":[],"readingPromptWords":[],"vocabularyOptions":[]"#

  return #"""
    {
      "id": "lesson", "title": "At the station", "description": "Buy a ticket.", "language": "pt",
      "targetLanguage": "en", "level": "beginner", "canDo": null, "chapter": null, "drawing": null,
      "skills": [], "summary": null,
      "steps": [
        {
          "id": "translate", "position": 0, "kind": "translation", "skillId": null, "wordHints": null,
          "exercise": {
            "id": "translate", "position": 0, "kind": "translation", "content": {}, "sentence": null,
            \#(noOptions), "sentenceWordOptions": [], "wordBankOptions": [],
            "translationOptions": [\#(translations)],
            "word": {
              "id": "gate", "word": "gate", "translation": "portão", "audioUrl": null,
              "pronunciation": null, "romanization": null, "distractors": []
            }
          }
        },
        {
          "id": "choose", "position": 1, "kind": "check", "skillId": null, "citation": null,
          "image": null, "imagePending": false, "marks": null,
          "content": {
            "question": "Where does it leave from?", "basis": null,
            "options": [
              { "id": "right", "isCorrect": true, "reason": "It does.", "text": "Platform two" },
              { "id": "wrong", "isCorrect": false, "reason": "Not today.", "text": "Platform six" }
            ]
          }
        },
        {
          "id": "answer", "position": 2, "kind": "reply", "skillId": null, "wordHints": null,
          "exercise": {
            "id": "answer", "position": 2, "kind": "reply", \#(noOptions),
            "content": {
              "cue": "Peça uma passagem.", "partner": "Ticket clerk",
              "thread": [{ "speaker": "them", "text": "Hello!", "translation": "Olá!" }]
            },
            "sentence": {
              "id": "sentence", "sentence": "A ticket please", "translation": "Uma passagem, por favor",
              "explanation": null, "audioUrl": null, "romanization": null, "distractors": ["door"],
              "ordersPending": false, "otherSentenceOrders": [], "otherTranslationOrders": [],
              "readsItself": false
            },
            "sentenceWordOptions": [\#(tiles)], "wordBankOptions": [\#(tiles)],
            "translationOptions": [], "word": null
          }
        }
      ]
    }
    """#
}

/// Half a second of silence, as a WAV file.
func silentUITestAudio() -> Data {
  let sound = Data(count: 8_000)

  func bytes(_ value: Int, _ count: Int) -> Data {
    Data((0..<count).map { UInt8(truncatingIfNeeded: value >> (8 * $0)) })
  }

  let format = [(1, 2), (1, 2), (8_000, 4), (16_000, 4), (2, 2), (16, 2)]
    .reduce(into: Data()) { $0 += bytes($1.0, $1.1) }
  return Data("RIFF".utf8) + bytes(36 + sound.count, 4) + Data("WAVEfmt ".utf8) + bytes(16, 4)
    + format + Data("data".utf8) + bytes(sound.count, 4) + sound
}
