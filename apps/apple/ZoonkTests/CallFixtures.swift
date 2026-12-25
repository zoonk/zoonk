/// Finished calls as the API sends them: a practice call and an exam task.
enum CallFixtures {
  static let goalID = "44444444-4444-4444-8444-444444444444"

  static let practiceCall = """
    {
      "challenge": null,
      "character": {"name": "Lucía", "place": "Madrid", "role": "Barista"},
      "exam": null, "examTask": null, "goalId": "\(goalID)",
      "hints": ["¿Me pone…?"], "id": "11111111-1111-4111-8111-111111111111",
      "kind": "practice", "level": "A2", "locked": false, "minutes": 5,
      "openingLine": "¡Hola! ¿Qué te pongo?",
      "result": {
        "brainPower": 30, "spokenSeconds": 180,
        "feedback": {
          "kind": "call", "communication": "You ordered a coffee and asked for the bill.",
          "strength": null,
          "corrections": [
            {
              "why": "Use “con” to say what you want in your coffee.",
              "occurrences": [{"said": "Un café de leche.", "better": "Un café con leche."}]
            },
            {
              "why": "Use “la” with feminine nouns like “cuenta” and “leche”.",
              "occurrences": [
                {"said": "El cuenta, por favor.", "better": "La cuenta, por favor."},
                {"said": "¿Tiene el leche fría?", "better": "¿Tiene la leche fría?"}
              ]
            }
          ],
          "pronunciation": [
            {"heard": "cuenta", "word": "cuenta", "respelling": "KWEN-tah", "tip": "Say “ue” as one quick sound."}
          ]
        }
      },
      "runningMockId": null, "situation": "Ordering at a café", "status": "completed", "targetLanguage": "es",
      "title": "Coffee in Madrid", "unit": {"chapterId": "66666666-6666-4666-8666-666666666666", "title": "At the café"}
    }
    """

  static let examTask = """
    {
      "challenge": null,
      "character": {"name": "Examinadora", "place": "Madrid", "role": "Examiner"},
      "exam": null, "goalId": "\(goalID)",
      "examTask": {
        "exam": "dele", "language": "es", "level": "B1",
        "paper": "Expresión e interacción orales", "source": "Instituto Cervantes",
        "title": "DELE B1",
        "card": {"instructions": [], "photos": [], "prompts": [], "summary": "A photo of a market",
                 "table": null, "text": null},
        "criteria": [
          {"display": "band", "halfBands": false, "key": "coherence", "levelBand": 2,
           "levelMark": 2, "maxBand": 3, "name": "Coherencia", "points": null, "sound": false,
           "voiceOnly": false},
          {"display": "band", "halfBands": false, "key": "fluency", "levelBand": 2,
           "levelMark": 2, "maxBand": 3, "name": "Fluidez", "points": null, "sound": true,
           "voiceOnly": true},
          {"display": "band", "halfBands": false, "key": "accuracy", "levelBand": 2,
           "levelMark": 2, "maxBand": 3, "name": "Corrección", "points": null, "sound": false,
           "voiceOnly": false}
        ],
        "cues": [], "nextTask": "dele-b1-3", "number": 2, "sectionId": null,
        "task": {"activity": "describePhoto", "key": "dele-b1-2",
                 "minutes": {"max": 3, "min": 2}, "mode": "monologue",
                 "name": "Describir una fotografía", "options": 1, "prepMinutes": 0,
                 "prepShared": null, "role": "examiner", "stimulus": "photos"},
        "taskCount": 4
      },
      "hints": [], "id": "44444444-1111-4111-8111-111111111111",
      "kind": "examSpeaking", "level": "B1", "locked": false, "minutes": 3,
      "objectives": [], "openingLine": "Describe la foto.",
      "result": {
        "brainPower": 25, "spokenSeconds": 150,
        "feedback": {
          "kind": "examSpeaking", "brief": false, "heard": true, "focus": "accuracy",
          "criteria": [
            {"criterion": "coherence", "bandLow": 2, "bandHigh": 2, "standing": "at",
             "estimate": {"display": "band", "low": 2, "high": 2, "max": 3},
             "evidence": "You described the photo in order.", "tip": "Add one sentence on how it feels."},
            {"criterion": "fluency", "bandLow": 2, "bandHigh": 2, "standing": "at",
             "estimate": {"display": "band", "low": 2, "high": 2, "max": 3},
             "evidence": "Few long pauses.", "tip": "Keep going when you look for a word."},
            {"criterion": "accuracy", "bandLow": 1, "bandHigh": 2, "standing": "near",
             "estimate": {"display": "band", "low": 1, "high": 2, "max": 3},
             "evidence": "“Hay mucho gente” needed “mucha”.", "tip": "Check the ending of words before nouns."}
          ]
        }
      },
      "runningMockId": null, "situation": "Describe a photo", "status": "completed", "targetLanguage": "es",
      "title": "Describir una fotografía", "unit": null
    }
    """
}
