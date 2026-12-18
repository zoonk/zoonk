package com.zoonk.android.feature.player.language

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.player.model.LanguageExercise
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.api.models.LessonExercise
import com.zoonk.api.models.LessonExerciseAlphabetContent
import com.zoonk.api.models.LessonExerciseAlphabetFillBlankOptionsInner
import com.zoonk.api.models.LessonExerciseAlphabetReadingPromptWordsInner
import com.zoonk.api.models.LessonExerciseAlphabetSentence
import com.zoonk.api.models.LessonExerciseAlphabetTranslationOptionsInner
import com.zoonk.api.models.LessonExerciseAlphabetWord
import com.zoonk.api.models.LessonExerciseFillBlankContent
import com.zoonk.api.models.LessonExerciseMatchColumnsContentPairsInner
import com.zoonk.api.models.LessonExerciseMultipleChoiceContent
import com.zoonk.api.models.LessonExerciseReplyContent
import com.zoonk.api.models.LessonExerciseReplyContentThreadInner

// The contract's names for a language screen's parts, so code reads by meaning, not by union position.
typealias ExerciseWord = LessonExerciseAlphabetWord
typealias ExerciseSentence = LessonExerciseAlphabetSentence
typealias WordBankOption = LessonExerciseAlphabetFillBlankOptionsInner
typealias TranslationOption = LessonExerciseAlphabetTranslationOptionsInner
typealias ReadingPromptWord = LessonExerciseAlphabetReadingPromptWordsInner
typealias AlphabetContent = LessonExerciseAlphabetContent
typealias FillBlankContent = LessonExerciseFillBlankContent
typealias MatchPair = LessonExerciseMatchColumnsContentPairsInner
typealias MultipleChoiceContent = LessonExerciseMultipleChoiceContent
typealias ReplyContent = LessonExerciseReplyContent
typealias ReplyLine = LessonExerciseReplyContentThreadInner

/** What every language screen carries, with its kind's own content; the generated union has eight copies. */
@Immutable
data class Exercise(
    val word: ExerciseWord?,
    val sentence: ExerciseSentence?,
    val translationOptions: List<TranslationOption>,
    val fillBlankOptions: List<WordBankOption>,
    val wordBankOptions: List<WordBankOption>,
    val sentenceWordOptions: List<WordBankOption>,
    val readingPromptWords: List<ReadingPromptWord>,
    val matchColumnsRightItems: List<String>,
    val content: ExerciseContent,
)

@Immutable
sealed interface ExerciseContent {
    data class Alphabet(
        val content: AlphabetContent,
    ) : ExerciseContent

    data class FillBlank(
        val content: FillBlankContent,
    ) : ExerciseContent

    data class MatchColumns(
        val pairs: List<MatchPair>,
        val question: String?,
    ) : ExerciseContent

    data class MultipleChoice(
        val content: MultipleChoiceContent,
    ) : ExerciseContent

    /** A turn of a conversation: the reply is the shared sentence; [id] is the turn's, which its line plays once for. */
    data class Reply(
        val content: ReplyContent,
        val id: String,
    ) : ExerciseContent

    /** Listening, reading, translation and vocabulary read the shared word or sentence. */
    data object Shared : ExerciseContent
}

fun LanguageExercise.toExercise(): Exercise? =
    when (this) {
        is LessonExercise.LessonExerciseAlphabetValue -> {
            with(value) {
                Exercise(
                    word,
                    sentence,
                    translationOptions,
                    fillBlankOptions,
                    wordBankOptions,
                    sentenceWordOptions,
                    readingPromptWords,
                    matchColumnsRightItems,
                    ExerciseContent.Alphabet(content),
                )
            }
        }

        is LessonExercise.LessonExerciseFillBlankValue -> {
            with(value) {
                Exercise(
                    word,
                    sentence,
                    translationOptions,
                    fillBlankOptions,
                    wordBankOptions,
                    sentenceWordOptions,
                    readingPromptWords,
                    matchColumnsRightItems,
                    ExerciseContent.FillBlank(content),
                )
            }
        }

        is LessonExercise.LessonExerciseListeningValue -> {
            with(value) {
                Exercise(
                    word,
                    sentence,
                    translationOptions,
                    fillBlankOptions,
                    wordBankOptions,
                    sentenceWordOptions,
                    readingPromptWords,
                    matchColumnsRightItems,
                    ExerciseContent.Shared,
                )
            }
        }

        is LessonExercise.LessonExerciseMatchColumnsValue -> {
            with(value) {
                Exercise(
                    word,
                    sentence,
                    translationOptions,
                    fillBlankOptions,
                    wordBankOptions,
                    sentenceWordOptions,
                    readingPromptWords,
                    matchColumnsRightItems,
                    ExerciseContent.MatchColumns(content.pairs, content.question),
                )
            }
        }

        is LessonExercise.LessonExerciseMultipleChoiceValue -> {
            with(value) {
                Exercise(
                    word,
                    sentence,
                    translationOptions,
                    fillBlankOptions,
                    wordBankOptions,
                    sentenceWordOptions,
                    readingPromptWords,
                    matchColumnsRightItems,
                    ExerciseContent.MultipleChoice(content),
                )
            }
        }

        is LessonExercise.LessonExerciseReadingValue -> {
            with(value) {
                Exercise(
                    word,
                    sentence,
                    translationOptions,
                    fillBlankOptions,
                    wordBankOptions,
                    sentenceWordOptions,
                    readingPromptWords,
                    matchColumnsRightItems,
                    ExerciseContent.Shared,
                )
            }
        }

        is LessonExercise.LessonExerciseReplyValue -> {
            with(value) {
                Exercise(
                    word,
                    sentence,
                    translationOptions,
                    fillBlankOptions,
                    wordBankOptions,
                    sentenceWordOptions,
                    readingPromptWords,
                    matchColumnsRightItems,
                    ExerciseContent.Reply(content, id.toString()),
                )
            }
        }

        is LessonExercise.LessonExerciseTranslationValue -> {
            with(value) {
                Exercise(
                    word,
                    sentence,
                    translationOptions,
                    fillBlankOptions,
                    wordBankOptions,
                    sentenceWordOptions,
                    readingPromptWords,
                    matchColumnsRightItems,
                    ExerciseContent.Shared,
                )
            }
        }

        is LessonExercise.LessonExerciseVocabularyValue -> {
            with(value) {
                Exercise(
                    word,
                    sentence,
                    translationOptions,
                    fillBlankOptions,
                    wordBankOptions,
                    sentenceWordOptions,
                    readingPromptWords,
                    matchColumnsRightItems,
                    ExerciseContent.Shared,
                )
            }
        }

        else -> {
            null
        }
    }

/** A listening screen whose sentence is its own answer, as in a lesson in the learner's own language: showing it gives the answer away. */
val LessonStep.isDictation: Boolean
    get() {
        val language = content as? StepContent.Language ?: return false
        return language.kind == StepKind.Listening && language.exercise
            .toExercise()
            ?.sentence
            ?.readsItself == true
    }
