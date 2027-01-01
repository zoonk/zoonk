package com.zoonk.schools.student.language

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.schools.api.models.CheckLanguageStartOutputQuestion
import com.zoonk.schools.api.models.DayItemOpensClassSubjectIdCourseIdLessonId
import com.zoonk.schools.api.models.LanguageLevelTestAnswerInput
import com.zoonk.schools.api.models.ReviewLanguageWordsInputAnswer
import com.zoonk.schools.api.models.ReviewLanguageWordsOutput
import com.zoonk.schools.api.models.ReviewLanguageWordsOutputQuestion
import com.zoonk.schools.api.models.SeeMyLanguageInput
import com.zoonk.schools.data.StudentStore
import kotlinx.coroutines.launch
import java.util.UUID

internal data class WordReview(
    val word: ReviewLanguageWordsOutputQuestion,
    val lesson: UUID?,
    val choice: String? = null,
    val result: ReviewLanguageWordsOutput? = null,
)

internal class LanguageModel(
    private val store: StudentStore,
    private val course: SeeMyLanguageInput,
) : ViewModel() {
    val visit =
        Visit {
            review = null
            question = null
        }
    val opened = visit.outcome<String>()
    val failed = visit.outcome<Unit>()
    val read = store.languages.lessons[course]
    var review by mutableStateOf<WordReview?>(null)
        private set
    var question by mutableStateOf<CheckLanguageStartOutputQuestion?>(null)
        private set
    var busy by mutableStateOf(false)
        private set

    fun check(answer: LanguageLevelTestAnswerInput? = null) =
        ask {
            when (val result = store.languages.placement(course, answer)) {
                is MutationResult.Done -> {
                    if (visit.number == it) question = result.value.question
                }

                is MutationResult.Failed -> {
                    failed.send(it, Unit)
                }

                MutationResult.Obsolete -> {}
            }
        }

    fun start(id: UUID) = ask { open(it, id) }

    fun words(lesson: UUID?) =
        ask { asked ->
            when (val result = store.languages.review(course, lesson != null, null)) {
                is MutationResult.Done -> {
                    if (visit.number == asked) {
                        val next = result.value.question
                        if (next != null) {
                            review = WordReview(next, lesson)
                        } else if (lesson != null) {
                            open(asked, lesson)
                        }
                    }
                }

                is MutationResult.Failed -> {
                    failed.send(asked, Unit)
                }

                MutationResult.Obsolete -> {}
            }
        }

    fun choose(meaning: String) {
        val current = review?.takeIf { it.result == null } ?: return
        val answer = ReviewLanguageWordsInputAnswer(id = current.word.id, meaning = meaning, workId = current.word.workId)
        ask { asked ->
            when (val result = store.languages.review(course, current.lesson != null, answer)) {
                is MutationResult.Done -> {
                    if (visit.number == asked) review = current.copy(choice = meaning, result = result.value)
                }

                is MutationResult.Failed -> {
                    failed.send(asked, Unit)
                }

                MutationResult.Obsolete -> {}
            }
        }
    }

    fun next() {
        val current = review ?: return
        val result = current.result ?: return
        review = result.question?.let { WordReview(it, current.lesson) }
        if (review == null) current.lesson?.let(::start)
    }

    private suspend fun open(
        asked: Int,
        lesson: UUID,
    ) {
        val item =
            DayItemOpensClassSubjectIdCourseIdLessonId(
                classSubjectId = course.classSubjectId.toString(),
                courseId = course.courseId.toString(),
                lessonId = lesson.toString(),
            )
        when (val result = store.openLesson(item)) {
            is MutationResult.Done -> {
                opened.send(asked, result.value)
            }

            is MutationResult.Failed -> {
                failed.send(asked, Unit)
            }

            MutationResult.Obsolete -> {}
        }
    }

    private fun ask(request: suspend (Int) -> Unit) {
        if (busy) return
        busy = true
        val asked = visit.number
        viewModelScope.launch {
            try {
                request(asked)
            } finally {
                busy = false
            }
        }
    }
}
