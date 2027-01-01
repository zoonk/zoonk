package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.SpreadScreen
import com.zoonk.api.models.CompanyCourse
import com.zoonk.api.models.CompanyCourseLesson
import kotlinx.coroutines.launch
import java.util.UUID

/**
 * Main's `CourseScreen`. The address of a lesson by itself plays it over its company's page, and a course that left the page
 * opens what the company has instead, since its address may be on a printed poster.
 */
@Composable
fun CompanyCourseScreen(
    route: AppRoute.CompanyCourse,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val language = currentLocale().language
    val resource = app.brands.course[CourseInLanguage(route.brandSlug, route.slug, language)]
    val state by resource.collectShown()
    val finished by app.finishedLessons.ids.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val course = (state as? LoadState.Loaded)?.value

    if (course?.isCourse == false || state == LoadState.Failed(ApiError.NotFound)) {
        LaunchedEffect(Unit) {
            navigator.back()
            navigator.open(AppRoute.Brand(route.brandSlug))
            course?.let {
                val lesson = app.brands.lesson[PageLessonAddress(route.brandSlug, it.slug, lessonSlug = null, language)]
                // A lesson that can't play sent someone here, so opening it again would only lead back.
                if (lesson.state.value != LoadState.Failed(ApiError.NotFound)) navigator.open(it.route(route.brandSlug))
            }
        }
        return
    }

    ResourceScaffold(
        state,
        onBack = { navigator.back() },
        onRetry = { scope.launch { resource.refresh() } },
        onGoHome = { navigator.showRoot(AppTab.Learn) },
    ) { shown ->
        CoursePage(shown, finished, onBack = { navigator.back() }) {
            navigator.open(AppRoute.CompanyLesson(route.brandSlug, shown.slug, it.slug))
        }
    }
}

/** What a course leads to, everything in it at once, and one button that starts it or goes on. */
@Composable
internal fun CoursePage(
    course: CompanyCourse,
    finished: Set<UUID>,
    onBack: () -> Unit,
    onOpen: (CompanyCourseLesson) -> Unit,
) {
    val progress = remember(course, finished) { CourseProgress(course, finished) }

    SpreadScreen(fillsPage = true) {
        PageScaffold(
            onBack = onBack,
            title = { Text(course.title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
            bottomBar = {
                TaskActions { main ->
                    Button(
                        onClick = { onOpen(progress.next?.takeIf { progress.isStarted } ?: progress.lessons.first()) },
                        modifier = main,
                    ) {
                        Text(stringResource(progress.action))
                    }
                }
            },
        ) { padding ->
            FacingLists(
                Modifier.padding(padding),
                columns = { 1 },
                top = { wide(key = "course") { CourseHeader(course, progress) } },
                body = { chapters(course, progress, finished, onOpen) },
            )
        }
    }
}

private val CourseProgress.action: Int
    get() =
        when {
            !isStarted -> R.string.brands_course_start
            next == null -> R.string.brands_course_start_again
            else -> R.string.player_action_continue
        }

@Composable
private fun CourseHeader(
    course: CompanyCourse,
    progress: CourseProgress,
) = Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
    PageTitleRow(course.title)
    course.line?.let { ReadingText(it, Modifier.widthIn(max = BRAND_COLUMN_WIDTH), style = MaterialTheme.typography.bodyLarge) }
    course.needs?.let {
        ReadingText(
            it,
            Modifier.widthIn(max = BRAND_COLUMN_WIDTH),
            style = MaterialTheme.typography.bodyLarge.copy(color = MaterialTheme.colorScheme.onSurfaceVariant),
        )
    }
    CourseMeter(progress, Modifier.padding(top = 4.dp))
}

private fun LazyGridScope.chapters(
    course: CompanyCourse,
    progress: CourseProgress,
    finished: Set<UUID>,
    onOpen: (CompanyCourseLesson) -> Unit,
) {
    val next = progress.next?.takeIf { progress.isStarted }
    val numbers = progress.lessons.withIndex().associate { (index, lesson) -> lesson.id to index }

    course.chapters.forEach { chapter ->
        wide(key = chapter.id.toString()) {
            if (course.chapters.size > 1) {
                WholeWordsText(
                    chapter.title,
                    MaterialTheme.typography.titleLarge,
                    Modifier.padding(top = 28.dp, bottom = 4.dp).semantics { heading() },
                )
            } else {
                Spacer(Modifier.padding(top = 16.dp))
            }
        }
        items(chapter.lessons, key = { it.id.toString() }, contentType = { "lesson" }) { lesson ->
            LessonLine(
                lesson.title,
                number = numbers.getValue(lesson.id),
                isFinished = lesson.id in finished,
                isNext = lesson.id == next?.id,
            ) { onOpen(lesson) }
        }
    }
}

@Composable
private fun LessonLine(
    title: String,
    number: Int,
    isFinished: Boolean,
    isNext: Boolean,
    onClick: () -> Unit,
) {
    val upNext = stringResource(R.string.lessons_up_next)
    val style = MaterialTheme.typography.bodyLarge

    Row(
        Modifier
            .widthIn(max = BRAND_COLUMN_WIDTH)
            .opens(onClick)
            .semantics { if (isNext) stateDescription = upNext }
            .heightIn(min = 48.dp - PRESS_ROOM * 2),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.widthIn(min = 24.dp * glyphScale()), contentAlignment = Alignment.CenterEnd) {
            CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onSurfaceVariant) {
                if (isFinished) FinishedMark() else RowNumber(number)
            }
        }
        Text(title, Modifier.weight(1f), style = if (isNext) style.copy(fontWeight = FontWeight.SemiBold) else style)
    }
}
