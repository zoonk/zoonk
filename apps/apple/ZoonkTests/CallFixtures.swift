/// Finished calls as the API sends them: a practice call, a checkpoint, a speaking mock and an
/// exam task.
enum CallFixtures {
  static let goalID = "44444444-4444-4444-8444-444444444444"

  static let practiceCall = """
    {
      "challenge": null,
      "character": {"name": "Lucía", "place": "Madrid", "role": "Barista"},
      "exam": null, "examTask": null, "goalId": "\(goalID)",
      "hints": ["¿Me pone…?"], "id": "11111111-1111-4111-8111-111111111111",
      "kind": "practice", "level": "A2", "locked": false, "minutes": 5,
      "objectives": [
        {"description": "Order a coffee with milk", "label": "Pedir un café con leche", "met": true},
        {"description": "Ask how much it is", "label": "Preguntar el precio", "met": true},
        {"description": "Ask for the bill", "label": "Pedir la cuenta", "met": false}
      ],
      "openingLine": "¡Hola! ¿Qué te pongo?",
      "result": {
        "brainPower": 30, "passed": true, "spokenSeconds": 180, "stars": 2,
        "feedback": {
          "kind": "call", "encouragement": "Nice work.",
          "missedGoals": [
            {
              "label": "Pedir la cuenta", "said": null,
              "better": "¿Me trae la cuenta, por favor?",
              "why": "You didn't ask for the bill before saying goodbye."
            }
          ],
          "improve": {
            "said": "Quiero un café con leche.",
            "better": "¿Me pone un café con leche, por favor?",
            "why": "“¿Me pone…?” is how people order at a café in Spain."
          },
          "pronunciation": [
            {"word": "cuenta", "respelling": "KWEN-tah", "tip": "Say “ue” as one quick sound."}
          ],
          "wentWell": ["¿Cuánto es?", "Gracias, muy amable."]
        }
      },
      "runningMockId": null, "situation": "Ordering at a café", "status": "completed", "targetLanguage": "es",
      "title": "Coffee in Madrid", "unit": {"chapterId": "66666666-6666-4666-8666-666666666666", "title": "At the café"}
    }
    """

  static let bossCall = """
    {
      "challenge": "boss",
      "character": {"name": "Marta", "place": "Sevilla", "role": "Receptionist"},
      "exam": null, "examTask": null, "goalId": "\(goalID)",
      "hints": [], "id": "22222222-2222-4222-8222-222222222222",
      "kind": "checkpoint", "level": "A2", "locked": false, "minutes": 5,
      "objectives": [
        {"description": "Give your name", "label": "Decir tu nombre", "met": true},
        {"description": "Ask for a quiet room", "label": "Pedir una habitación tranquila", "met": false}
      ],
      "openingLine": "Buenas tardes.",
      "result": {
        "brainPower": 20, "passed": false, "spokenSeconds": 120, "stars": 1,
        "feedback": {
          "kind": "call", "encouragement": "Keep going.", "improve": null,
          "missedGoals": [
            {
              "label": "Pedir una habitación tranquila", "said": "Una habitación, por favor.",
              "better": "¿Tiene una habitación tranquila?",
              "why": "You asked for a room but not for a quiet one."
            }
          ],
          "pronunciation": [], "wentWell": ["Me llamo Ana."]
        }
      },
      "runningMockId": null, "situation": "Checking in at a hotel", "status": "completed", "targetLanguage": "es",
      "title": "Checking in", "unit": null
    }
    """

  static let speakingMock = """
    {
      "challenge": null,
      "character": {"name": "Examiner", "place": "London", "role": "Examiner"},
      "exam": "ielts", "examTask": null, "goalId": "\(goalID)",
      "hints": [], "id": "33333333-3333-4333-8333-333333333333",
      "kind": "speakingMock", "level": "B2", "locked": false, "minutes": 12,
      "objectives": [], "openingLine": "Good morning.",
      "result": {
        "brainPower": 40, "passed": true, "spokenSeconds": 600, "stars": 0,
        "feedback": {
          "kind": "speakingMock", "exam": "ielts", "focus": "lexicalResource",
          "overall": {"bandLow": 6.0, "bandHigh": 6.5},
          "criteria": [
            {"criterion": "fluencyCoherence", "bandLow": 6.5, "bandHigh": 6.5,
             "evidence": "You kept going with few pauses.", "tip": "Link ideas with “so” and “because”."},
            {"criterion": "lexicalResource", "bandLow": 5.5, "bandHigh": 6.0,
             "evidence": "You repeated “good” and “nice” often.", "tip": "Swap one plain word per answer."},
            {"criterion": "grammar", "bandLow": 6.0, "bandHigh": 6.0,
             "evidence": "Mostly simple sentences.", "tip": "Try one “if” sentence per answer."},
            {"criterion": "pronunciation", "bandLow": 6.5, "bandHigh": 7.0,
             "evidence": "Clear and easy to follow.", "tip": "Stress the key word in each sentence."}
          ]
        }
      },
      "runningMockId": null, "situation": "IELTS speaking", "status": "completed", "targetLanguage": "en",
      "title": "IELTS speaking mock", "unit": null
    }
    """

  static let toefl = """
    {
      "challenge": null,
      "character": {"name": "Examiner", "place": "London", "role": "Examiner"},
      "exam": "toefl", "examTask": null, "goalId": "\(goalID)",
      "hints": [], "id": "33333333-3333-4333-8333-333333333333",
      "kind": "speakingMock", "level": "B2", "locked": false, "minutes": 12,
      "objectives": [], "openingLine": "Good morning.",
      "result": {
        "brainPower": 40, "passed": true, "spokenSeconds": 600, "stars": 0,
        "feedback": {
          "kind": "speakingMock", "exam": "toefl", "focus": "vocabulary",
          "overall": {"bandLow": 5.0, "bandHigh": 5.5},
          "criteria": [
            {"criterion": "repetition", "bandLow": 5.0, "bandHigh": 5.5,
             "evidence": "You repeated every word.", "tip": "Keep the same rhythm."},
            {"criterion": "elaboration", "bandLow": 5.5, "bandHigh": 5.5,
             "evidence": "You gave a reason.", "tip": "Link ideas with “so” and “because”."},
            {"criterion": "vocabulary", "bandLow": 4.5, "bandHigh": 5.0,
             "evidence": "You repeated “good” and “nice” often.", "tip": "Swap one plain word per answer."},
            {"criterion": "grammar", "bandLow": 5.0, "bandHigh": 5.0,
             "evidence": "Mostly simple sentences.", "tip": "Try one “if” sentence per answer."},
            {"criterion": "delivery", "bandLow": 5.5, "bandHigh": 6.0,
             "evidence": "Clear and easy to follow.", "tip": "Stress the key word in each sentence."}
          ]
        }
      },
      "runningMockId": null, "situation": "TOEFL speaking", "status": "completed", "targetLanguage": "en",
      "title": "TOEFL speaking mock", "unit": null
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
        "brainPower": 25, "passed": true, "spokenSeconds": 150, "stars": 0,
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
