package com.zoonk.android.feature.player.language

import com.zoonk.android.feature.player.model.LanguageExercise
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.api.ApiJson

// Language screens as the API sends them, for tests and review screenshots.

internal const val WORD = """{"audioUrl":null,"distractors":[],"id":"w-1","pronunciation":"/ˈɡato/","romanization":null,
    "translation":"cat","word":"gato"}"""

internal fun sentence(audioUrl: String?) =
    """{"audioUrl":${audioUrl?.let { "\"$it\"" } ?: "null"},"distractors":[],"explanation":null,"id":"s-1",
       "ordersPending":false,"otherSentenceOrders":[],"otherTranslationOrders":[],"readsItself":false,"romanization":null,"sentence":"Yo veo un gato.","translation":"I see a cat.","translationDistractors":[]}"""

internal fun bank(
    vararg words: String,
    tileWords: Map<String, String> = emptyMap(),
    audioUrl: String? = null,
) = ApiJson.encodeToString(words.map { WordBankOption(audioUrl, null, null, it, tileWords[it]) })

internal fun promptWords(vararg words: Pair<String, String?>) =
    words.joinToString(",", "[", "]") { (word, translation) ->
        """{"translation":${translation?.let { "\"$it\"" } ?: "null"},"word":"$word"}"""
    }

internal fun step(
    id: String,
    kind: StepKind,
    apiKind: String,
    content: String = "{}",
    word: String = "null",
    sentence: String = "null",
    wordBank: String = "[]",
    sentenceWords: String = "[]",
    fillBlank: String = "[]",
    translations: String = "[]",
    rightItems: String = "[]",
    hints: String? = null,
    promptWords: String = "[]",
) = LessonStep(
    id,
    null,
    StepContent.Language(
        kind,
        ApiJson.decodeFromString(
            LanguageExercise.serializer(),
            """
            {"content":$content,"fillBlankOptions":$fillBlank,"id":"00000000-0000-4000-8000-000000000001","kind":"$apiKind",
             "matchColumnsRightItems":$rightItems,"position":0,"readingPromptWords":$promptWords,"sentence":$sentence,
             "sentenceWordOptions":$sentenceWords,"translationOptions":$translations,"vocabularyOptions":[],"word":$word,"wordBankOptions":$wordBank}
            """.trimIndent(),
        ),
        hints?.let {
            ApiJson.decodeFromString(
                com.zoonk.android.feature.player.model.WordHints
                    .serializer(),
                it,
            )
        },
    ),
)

internal fun reading(
    id: String,
    tileWords: Map<String, String> = emptyMap(),
    audioUrl: String? = null,
) = step(
    id,
    StepKind.Reading,
    "reading",
    sentence = sentence(null),
    wordBank = bank("un", "Yo", "gato.", "veo", tileWords = tileWords, audioUrl = audioUrl),
    sentenceWords = bank("Yo", "veo", "un", "gato."),
    promptWords = promptWords("I" to "Yo", "see" to "veo", "a" to "un", "cat." to "gato"),
)

/** A sentence long enough to wrap the answer onto more lines on a phone, in the order it's built. */
internal val LONG_SENTENCE = listOf("The", "common", "thread", "in", "my", "experience", "is", "improving", "processes")

internal fun longReading(id: String) =
    step(
        id,
        StepKind.Reading,
        "reading",
        sentence =
            """{"audioUrl":null,"distractors":[],"explanation":null,"id":"s-2","ordersPending":false,"otherSentenceOrders":[],"otherTranslationOrders":[],"readsItself":false,"romanization":null,
               "sentence":"${LONG_SENTENCE.joinToString(" ")}",
               "translation":"O fio condutor da minha experiência é melhorar processos","translationDistractors":[]}""",
        wordBank =
            bank(
                "in",
                "common",
                "processes",
                "my",
                "improves",
                "am",
                "experience",
                "The",
                "those",
                "thread",
                "is",
                "improving",
                tileWords = mapOf("The" to "the"),
            ),
        sentenceWords = bank(*LONG_SENTENCE.toTypedArray()),
        promptWords = promptWords(*"O fio condutor da minha experiência é melhorar processos".split(" ").map { it to null }.toTypedArray()),
    )

internal fun listening(
    id: String,
    audioUrl: String?,
    tileWords: Map<String, String> = emptyMap(),
) = step(
    id,
    StepKind.Listening,
    "listening",
    sentence = sentence(audioUrl),
    wordBank = bank("cat.", "I", "see", "a", tileWords = tileWords),
)

/** A sentence to hear that is its own answer, as in a lesson in the learner's own language. */
internal fun dictation(id: String) =
    step(
        id,
        StepKind.Listening,
        "listening",
        sentence =
            """{"audioUrl":"https://audio.zoonk.test/dictation.mp3","distractors":[],"explanation":null,"id":"s-4","ordersPending":false,
               "otherSentenceOrders":[],"otherTranslationOrders":[],"readsItself":true,"romanization":null,"sentence":"I see a cat.",
               "translation":"I see a cat.","translationDistractors":[]}""",
        wordBank = bank("cat.", "I", "see", "a"),
    )

internal fun fillBlank(id: String) =
    step(
        id,
        StepKind.FillBlank,
        "fillBlank",
        content = """{"answers":["pay"],"distractors":["rent"],"feedback":"You pay rent.","question":"Fill in the blank",
            "template":"I [BLANK] rent."}""",
        fillBlank = bank("rent", "pay"),
    )

internal fun matchColumns(id: String) =
    step(
        id,
        StepKind.MatchColumns,
        "matchColumns",
        content = """{"pairs":[{"left":"hola","right":"hello"},{"left":"gato","right":"cat"}]}""",
        rightItems = """["cat","hello"]""",
    )

internal fun vocabulary(
    id: String,
    audioUrl: String? = null,
) = step(
    id,
    StepKind.Vocabulary,
    "vocabulary",
    word = WORD.withAudio(audioUrl),
    hints = """{"note":"You say it to a cat.","pronunciationTip":null}""",
)

internal fun translation(
    id: String,
    audioUrl: String? = null,
) = step(
    id,
    StepKind.Translation,
    "translation",
    word = WORD,
    translations =
        """[{"audioUrl":null,"id":"w-2","romanization":null,"word":"perro"},{"audioUrl":null,"id":"w-1",
            "romanization":null,"word":"gato"}]""".withAudio(audioUrl),
)

internal fun multipleChoice(id: String) =
    step(
        id,
        StepKind.MultipleChoice,
        "multipleChoice",
        content =
            """{"options":[{"feedback":"Yes.","id":"bed","isCorrect":true,"text":"On the bed"},{"feedback":"No.","id":"sofa",
                "isCorrect":false,"text":"On the sofa"}],
               "question":"El gato está en la cama. Where is the cat?"}""",
    )

internal fun alphabet(
    id: String,
    audioUrl: String? = null,
) = step(
    id,
    StepKind.Alphabet,
    "alphabet",
    content =
        """{"audioText":"eñe","audioUrl":null,"forms":[{"label":"Capital","symbol":"Ñ"}],
            "pronunciation":"like ny in canyon","readingAid":"enye","symbol":"ñ"}""".withAudio(audioUrl),
)

private fun String.withAudio(url: String?) = if (url == null) this else replaceFirst(""""audioUrl":null""", """"audioUrl":"$url"""")
