package com.zoonk.android.feature.howitworks

import androidx.activity.compose.LocalActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelStoreOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.LocalViewModelStoreOwner
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.EventTracker
import com.zoonk.android.data.LocalEventTracker
import com.zoonk.api.models.ExamSubjectWorth
import com.zoonk.api.models.PathGoal
import com.zoonk.api.models.PathOnboarding
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** What the drawings say of the learner's own goal; each does without what isn't known yet. */
class StoryFacts(
    val firstLesson: String?,
    /** An exam's subjects in its notice's order, and what they count. */
    val subjects: List<String>,
    val worth: List<ExamSubjectWorth>,
)

/**
 * Null for a later goal: whoever has a plan already knows how one works. [firstLesson]: lesson 1 by the name its run
 * gave it after this was read.
 */
fun PathOnboarding.storyFacts(firstLesson: String? = null): StoryFacts? =
    if (guide.firstGoal) {
        StoryFacts(firstLesson ?: guide.lesson.title, examSubjects.map { it.shortName ?: it.name }, examWorth)
    } else {
        null
    }

@Serializable
internal data class StoryPlace(
    val beat: Int = 0,
    val state: State = State.New,
    val turned: Boolean = false,
) {
    /** [New] until the learner presses something in it, [Told] once they reach its end. */
    enum class State { New, Open, Skipped, Told }
}

/**
 * Each goal's place in its story, kept by the activity as main keeps it in the tab: leaving the screen and coming back,
 * on the setup, Learn or Plan, finds it.
 */
internal class StoryPlaces(
    private val saved: SavedStateHandle,
) : ViewModel() {
    fun place(goalId: String) = saved.getStateFlow<String?>(goalId, null)

    fun keep(
        goalId: String,
        place: StoryPlace,
    ) {
        saved[goalId] = Json.encodeToString(place)
    }
}

class Story internal constructor(
    private val goalId: String,
    private val beats: List<Beat>,
    private val place: StoryPlace,
    private val tracker: EventTracker,
    private val keep: (StoryPlace) -> Unit,
) {
    val isNew: Boolean get() = place.state == StoryPlace.State.New
    val isOpen: Boolean get() = place.state == StoryPlace.State.Open
    val isTold: Boolean get() = place.state == StoryPlace.State.Told

    internal val count: Int get() = beats.size
    internal val index: Int = place.beat.coerceIn(beats.indices)
    internal val beat: Beat = beats[index]
    internal val turned: Boolean get() = place.turned

    internal val isOver: Boolean get() = turned && index == beats.lastIndex

    fun open() = keep(StoryPlace(state = StoryPlace.State.Open))

    internal fun press() {
        when {
            !turned -> keep(StoryPlace(index, StoryPlace.State.Open, turned = true))
            isOver -> close(StoryPlace.State.Told, "told")
            else -> keep(StoryPlace(index + 1, StoryPlace.State.Open))
        }
    }

    internal fun skip() = close(StoryPlace.State.Skipped, "skipped")

    private fun close(
        state: StoryPlace.State,
        status: String,
    ) {
        keep(place.copy(state = state))
        tracker.track(AnalyticsEvent.OnboardingProgressed("how_it_works_closed", goalId = goalId, step = beat.key, status = status))
    }
}

@Composable
fun rememberStory(
    goalId: String,
    kind: PathGoal.Kind,
): Story {
    val owner = LocalActivity.current as? ViewModelStoreOwner ?: checkNotNull(LocalViewModelStoreOwner.current)
    val places = viewModel(owner, key = "how-it-works") { StoryPlaces(createSavedStateHandle()) }
    val kept by places.place(goalId).collectAsStateWithLifecycle()
    val place = kept?.let { Json.decodeFromString<StoryPlace>(it) } ?: StoryPlace()
    return Story(goalId, kind.beats, place, LocalEventTracker.current) { places.keep(goalId, it) }
}
