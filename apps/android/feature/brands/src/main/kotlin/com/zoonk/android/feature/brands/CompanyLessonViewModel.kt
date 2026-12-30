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
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.api.models.PlayableLibraryStepExplanationContentAction
import kotlinx.coroutines.launch

/** What the bar's main action does on the screen in view. */
internal enum class LessonMove {
    Continue,
    SeeAnswer,

    /** The picture is what's pressed, so the bar's own way on is quiet. */
    PassRing,
    OpenProduct,

    /** The lesson is over, and its last screen had no way into the product. */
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

    private var picks by handle.saveable(key = "picks") { mutableStateOf(LinkedHashMap<String, String>()) }

    private var answered by handle.saveable(key = "answered") { mutableStateOf(ArrayList<String>()) }

    /** Null past the last screen, where the lesson is over. */
    val step: LessonStep? get() = lesson.steps.getOrNull(position)

    val isOver get() = step == null

    val action: PlayableLibraryStepExplanationContentAction? get() = (step?.content as? StepContent.Explanation)?.content?.action

    val pick: String? get() = step?.let { picks[it.id] }

    /** The guess in view shows its answer. */
    val showsAnswer: Boolean get() = step?.let { it.id in answered } == true

    val move: LessonMove
        get() {
            val content = step?.content
            return when {
                content == null -> LessonMove.Leave
                content is StepContent.Guess && !showsAnswer -> LessonMove.SeeAnswer
                action != null -> LessonMove.OpenProduct
                (content as? StepContent.Explanation)?.content?.ring != null -> LessonMove.PassRing
                else -> LessonMove.Continue
            }
        }

    /** The lesson after this one, read ahead so it opens with no wait. */
    val next: Resource<PageLesson>? =
        lesson.next?.let { brands.lesson[address.copy(courseSlug = it.courseSlug, place = it.place.toInt())] }

    init {
        arrive()
    }

    fun pick(optionId: String?) {
        val id = step?.id?.takeUnless { showsAnswer } ?: return
        visit.open()
        picks = LinkedHashMap(picks).apply { if (optionId == null) remove(id) else put(id, optionId) }
    }

    fun goOn() {
        val shown = step ?: return
        visit.open()
        when (move) {
            LessonMove.SeeAnswer -> {
                answered = ArrayList(answered + shown.id)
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

    /** What they passed so far goes out now, as they may not come back. */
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
