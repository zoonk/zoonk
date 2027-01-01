package com.zoonk.android.feature.brands

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.data.Resource
import com.zoonk.android.feature.activities.assignmentAnswer
import com.zoonk.android.feature.activities.assignmentPairs
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.steps.gradeSort
import com.zoonk.android.feature.player.steps.isSort
import com.zoonk.api.models.PlayableLibraryStepExplanationContentAction
import kotlinx.coroutines.launch

internal enum class LessonMove {
    Continue,
    SeeAnswer,
    Check,

    PassRing,
    OpenProduct,

    Leave,
}

/** One visit to a lesson on a company's page. It plays here alone: nothing in it is sent but what the company counts, or saved. */
@OptIn(SavedStateHandleSaveableApi::class)
internal class CompanyLessonViewModel(
    val lesson: PageLesson,
    private val address: PageLessonAddress,
    handle: SavedStateHandle,
    private val brands: BrandsStore,
    private val finished: FinishedLessons,
) : ViewModel() {
    private val visit = LessonVisit(viewModelScope) { brands.countVisit(address.brandSlug, lesson.id, it) }

    var position by handle.saveable(key = "position") { mutableIntStateOf(0) }
        private set

    private var picks by handle.saveable(key = "picks") { mutableStateOf(emptyMap<String, String>()) }

    private var sorted by handle.saveable(key = "sorted") { mutableStateOf(emptyMap<String, Map<String, String>>()) }

    private var answered by handle.saveable(key = "answered") { mutableStateOf(emptyList<String>()) }

    val step: LessonStep? get() = lesson.steps.getOrNull(position)

    val isOver get() = step == null

    private val stepAction get() = (step?.content as? StepContent.Explanation)?.content?.action

    /** What the button into the company's product opens, where the lesson leads to it: from its last screen, or a course's after it. */
    val action: PlayableLibraryStepExplanationContentAction?
        get() = if (isOver) lesson.endAction else stepAction.takeIf { position == lesson.steps.lastIndex }

    /** The place a screen on the way is about. */
    val link: PlayableLibraryStepExplanationContentAction? get() = stepAction.takeIf { action == null }

    val pick: String? get() = step?.let { picks[it.id] }

    /** Where someone put each case, once every one has a group. */
    val sorting: ActivityAnswer? get() = step?.let { sorted[it.id] }?.let(::assignmentAnswer)

    val sortResult: StepResult? get() = sorting?.takeIf { showsAnswer }?.let { step?.gradeSort(it) }

    val showsAnswer: Boolean get() = step?.let { it.id in answered } == true

    val move: LessonMove
        get() {
            val content = step?.content
            return when {
                content == null -> if (action != null && lesson.next == null) LessonMove.OpenProduct else LessonMove.Leave
                content is StepContent.Guess && !showsAnswer -> LessonMove.SeeAnswer
                step?.isSort == true && !showsAnswer -> LessonMove.Check
                action != null -> LessonMove.OpenProduct
                (content as? StepContent.Explanation)?.content?.ring != null -> LessonMove.PassRing
                else -> LessonMove.Continue
            }
        }

    val next: Resource<PageLesson>? =
        lesson.next?.let { brands.lesson[address.copy(courseSlug = it.courseSlug, lessonSlug = it.lessonSlug)] }

    init {
        arrive()
    }

    fun pick(optionId: String?) {
        val id = step?.id?.takeUnless { showsAnswer } ?: return
        visit.open()
        picks = if (optionId == null) picks - id else picks + (id to optionId)
    }

    fun sort(answer: ActivityAnswer?) {
        val id = step?.id?.takeUnless { showsAnswer } ?: return
        visit.open()
        val groups = answer.assignmentPairs
        sorted = if (groups == null) sorted - id else sorted + (id to groups)
    }

    fun goOn() {
        val shown = step ?: return
        visit.open()
        when (move) {
            LessonMove.SeeAnswer -> {
                answered = answered + shown.id
            }

            LessonMove.Check -> {
                if (sorting != null) answered = answered + shown.id
            }

            LessonMove.Continue, LessonMove.PassRing -> {
                moveTo(position + 1)
            }

            LessonMove.OpenProduct, LessonMove.Leave -> {}
        }
    }

    fun goBack() {
        if (position == 0) return
        visit.open()
        moveTo(position - 1)
    }

    fun openProduct() {
        visit.open()
        visit.goOn()
    }

    fun leave() = visit.leave()

    private fun moveTo(place: Int) {
        position = place
        arrive()
    }

    private fun arrive() {
        step?.let { visit.reach(it.id) }
        if (position < lesson.steps.lastIndex || position == 0) return
        finished.keep(lesson.id)
        visit.finish()
        next?.let { viewModelScope.launch { it.load() } }
    }

    override fun onCleared() = leave()
}
