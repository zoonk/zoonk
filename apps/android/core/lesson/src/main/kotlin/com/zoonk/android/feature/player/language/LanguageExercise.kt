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

/** A language screen's content, with the shared fields its kind reads; the generated union has a copy of them for each kind. */
@Immutable
data class Exercise(
    val content: ExerciseContent,
    val word: ExerciseWord? = null,
    val sentence: ExerciseSentence? = null,
    val translationOptions: List<TranslationOption> = emptyList(),
    val fillBlankOptions: List<WordBankOption> = emptyList(),
    val wordBankOptions: List<WordBankOption> = emptyList(),
    val sentenceWordOptions: List<WordBankOption> = emptyList(),
    val readingPromptWords: List<ReadingPromptWord> = emptyList(),
    val matchColumnsRightItems: List<String> = emptyList(),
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
            Exercise(ExerciseContent.Alphabet(value.content))
        }

        is LessonExercise.LessonExerciseFillBlankValue -> {
            Exercise(
                ExerciseContent.FillBlank(value.content),
                fillBlankOptions = value.fillBlankOptions,
            )
        }

        is LessonExercise.LessonExerciseListeningValue -> {
            Exercise(
                ExerciseContent.Shared,
                sentence = value.sentence,
                wordBankOptions = value.wordBankOptions,
            )
        }

        is LessonExercise.LessonExerciseMatchColumnsValue -> {
            Exercise(
                ExerciseContent.MatchColumns(value.content.pairs, value.content.question),
                matchColumnsRightItems = value.matchColumnsRightItems,
            )
        }

        is LessonExercise.LessonExerciseMultipleChoiceValue -> {
            Exercise(ExerciseContent.MultipleChoice(value.content))
        }

        is LessonExercise.LessonExerciseReadingValue -> {
            Exercise(
                ExerciseContent.Shared,
                sentence = value.sentence,
                wordBankOptions = value.wordBankOptions,
                sentenceWordOptions = value.sentenceWordOptions,
                readingPromptWords = value.readingPromptWords,
            )
        }

        is LessonExercise.LessonExerciseReplyValue -> {
            Exercise(
                ExerciseContent.Reply(value.content, value.id.toString()),
                sentence = value.sentence,
                wordBankOptions = value.wordBankOptions,
                sentenceWordOptions = value.sentenceWordOptions,
            )
        }

        is LessonExercise.LessonExerciseTranslationValue -> {
            Exercise(
                ExerciseContent.Shared,
                word = value.word,
                translationOptions = value.translationOptions,
            )
        }

        is LessonExercise.LessonExerciseVocabularyValue -> {
            Exercise(
                ExerciseContent.Shared,
                word = value.word,
            )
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
