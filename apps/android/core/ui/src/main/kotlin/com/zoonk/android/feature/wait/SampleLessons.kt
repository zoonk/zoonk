package com.zoonk.android.feature.wait

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CollectionInfo
import androidx.compose.ui.semantics.collectionInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.catalog.GoalSampleLessonsKey
import com.zoonk.android.feature.catalog.SampleLessonStore
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListRowPlay
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.api.models.SampleLesson

/**
 * The lessons to try a screen offers and what a row does: [play] opens one at once, [playing] is the one on its way for a
 * screen that saves something first.
 */
class TryLessons(
    val lessons: List<SampleLesson>,
    val play: (SampleLesson) -> Unit,
    val playing: String? = null,
)

val LocalTryLessons = compositionLocalOf<TryLessons?> { null }

/** The lessons to try in the app's language; none until they load, so nothing waits for them. */
@Composable
fun rememberSampleLessons(store: SampleLessonStore): List<SampleLesson> {
    val state by store.lessons[currentLocale().language].collectShown()
    return state.value.orEmpty()
}

/** The lessons to try while [goalId] waits, as the server lists them: its own course is left out there. */
@Composable
fun rememberGoalSampleLessons(
    store: SampleLessonStore,
    goalId: String,
): List<SampleLesson> {
    val state by store.goalLessons[GoalSampleLessonsKey(goalId, currentLocale().language)].collectShown()
    return state.value.orEmpty()
}

private val SampleLesson.Kind.icon: Int
    get() =
        when (this) {
            SampleLesson.Kind.LANGUAGE -> R.drawable.ic_translate
            SampleLesson.Kind.EXAM -> R.drawable.ic_school
            SampleLesson.Kind.LEARN, SampleLesson.Kind.UNKNOWN_DEFAULT_OPEN_API -> R.drawable.ic_menu_book
        }

/** Main's `SampleLessonRows`: per row the kind's mark, the course with the lesson under it, its minutes and a play mark. */
@Composable
fun SampleLessonRows(
    lessons: List<SampleLesson>,
    onPlay: (SampleLesson) -> Unit,
    modifier: Modifier = Modifier,
    playing: String? = null,
    enabled: Boolean = true,
) {
    // A list under its heading, as main's rows are: TalkBack says how many rows, and the heading names them once.
    Column(modifier.bleed(LIST_ITEM_INSET).semantics { collectionInfo = CollectionInfo(rowCount = lessons.size, columnCount = 1) }) {
        lessons.forEachIndexed { index, item ->
            if (index > 0) ListDivider()
            ListRow(
                headline = { Text(item.course.title) },
                onClick = { onPlay(item) },
                enabled = enabled,
                busy = playing == item.lesson.id.toString(),
                leading = { MarkIcon(item.kind.icon) },
                supporting = listRowDescription(item.lesson.title),
                meta = { Text(formatDuration(item.lesson.minutes * 60, currentLocale())) },
                trailing = { ListRowPlay() },
            )
        }
    }
}

/** Main's `SampleLessons`: "Try a lesson" over the rows, drawn only when there's a lesson to try. */
@Composable
fun SampleLessons(
    lessons: List<SampleLesson>,
    onPlay: (SampleLesson) -> Unit,
    modifier: Modifier = Modifier,
    playing: String? = null,
    enabled: Boolean = true,
) {
    if (lessons.isEmpty()) return
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        SectionHeader(stringResource(R.string.wait_try_lesson))
        SampleLessonRows(lessons, onPlay, playing = playing, enabled = enabled)
    }
}

/**
 * Main's `listFirstLessonSampleLessons`: lessons to try only while the goal's own lesson 1 ([lessonId]) is written. A
 * tried one counts for that goal, and its end leads back.
 */
@Composable
fun rememberFirstLessonTries(
    app: AppContainer,
    goalId: String?,
    lessonId: String?,
    open: (AppRoute) -> Unit,
): TryLessons? {
    val setup =
        goalId?.let {
            app.onboarding.onboardings[it]
                .collectShown()
                .value.value
        }
    if (goalId == null || lessonId == null || setup?.firstLesson?.id?.toString() != lessonId) return null
    return TryLessons(
        rememberGoalSampleLessons(app.sampleLessons, goalId),
        play = { open(AppRoute.Lesson(it.lesson.id.toString(), tried = AppRoute.Lesson.Tried(goalId))) },
    )
}

/** The lessons to try under a goal box: a row plays its lesson with no goal and no account, and its end says where it fits. */
@Composable
fun rememberEntryTries(
    app: AppContainer,
    open: (AppRoute) -> Unit,
): TryLessons =
    TryLessons(rememberSampleLessons(app.sampleLessons), play = {
        open(AppRoute.Lesson(it.lesson.id.toString(), tried = AppRoute.Lesson.Tried()))
    })
