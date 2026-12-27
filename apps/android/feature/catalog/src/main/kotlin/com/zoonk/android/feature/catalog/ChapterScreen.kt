package com.zoonk.android.feature.catalog

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.TrackShown
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.feedback.FeedbackTarget
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.formatTotalDuration
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.CatalogTryLesson
import com.zoonk.api.models.CourseChapter
import com.zoonk.api.models.FeedbackSubmissionContext

/** A chapter as its course places it, drawn from the course's outline; only the lesson to try is the chapter's own read. */
@Composable
fun ChapterScreen(
    route: AppRoute.CatalogChapter,
    app: AppContainer,
    navigator: AppNavigator,
    catalog: CatalogStore = app.catalog,
) {
    val detail = catalog.course[route.courseId]
    val state by detail.collectShown()
    val chapter = catalog.chapter[ChapterInCourse(route.chapterId, route.courseId)]
    val chapterState by chapter.collectShown()
    val started =
        catalog.isStarted(
            chapterState.value
                ?.tryLesson
                ?.lessonId
                ?.toString(),
        )
    val place = state.value?.let { placeOf(it, route.chapterId) }
    val shown = if (state is LoadState.Loaded && place == null) LoadState.Failed(ApiError.NotFound) else state

    val report = FeedbackTarget("chapter", FeedbackSubmissionContext.ContentKind.CHAPTER, route.chapterId.toUuidOrNull())

    if (shown is LoadState.Loaded) TrackShown(AnalyticsEvent.PublicPageViewed(route.chapterId, AnalyticsEvent.PublicPage.Chapter))
    CatalogPage(
        app,
        navigator,
        detail,
        shown,
        place?.chapter?.title,
        AppRoute.CourseStart(route.courseId, place?.startChapterId),
        report,
        shareUrl = place?.let { state.value?.course?.shareUrl(it.chapter.slug) },
        alsoShown = listOf(chapter),
    ) { value, layout ->
        placeOf(
            value,
            route.chapterId,
        )?.let { chapterBlocks(app, navigator, value, it, chapterState.value?.tryLesson, started, layout) }.orEmpty()
    }
}

internal data class ChapterPlace(
    val chapter: CourseChapter,
    val number: Int,
    val total: Int,
) {
    /** The chapter a plan from this chapter's page starts at; null for the whole course. */
    val startChapterId: String? get() = chapter.id.toString().takeIf { chapter.lessons.isNotEmpty() && number > 1 }
}

internal fun placeOf(
    detail: CourseDetail,
    chapterId: String,
): ChapterPlace? {
    val index = detail.chapters.indexOfFirst { it.id.toString() == chapterId }
    return detail.chapters.getOrNull(index)?.let { ChapterPlace(it, index + 1, detail.chapters.size) }
}

private fun chapterBlocks(
    app: AppContainer,
    navigator: AppNavigator,
    detail: CourseDetail,
    place: ChapterPlace,
    tryLesson: CatalogTryLesson?,
    started: Boolean,
    layout: CatalogPageLayout,
): List<CatalogBlock> {
    val chapter = place.chapter
    val courseId = detail.course.id.toString()
    val hasLesson = chapter.lessons.isNotEmpty()
    val lessonTitle = tryLesson?.let { preview -> chapter.lessons.firstOrNull { it.id == preview.lessonId }?.title }
    val startChapterId = place.startChapterId

    return buildList {
        add(
            CatalogBlock("hero") {
                val hero = @Composable { modifier: Modifier ->
                    Column(modifier.widthIn(max = COLUMN_WIDTH)) {
                        CourseEyebrow(navigator, detail)
                        Spacer(Modifier.size(8.dp))
                        Text(
                            chapter.title,
                            modifier = Modifier.pageTitle(),
                            style = MaterialTheme.typography.displaySmall,
                        )
                        Spacer(Modifier.size(12.dp))
                        ReadingText(
                            chapter.description,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.zoonkType.lead,
                        )
                        Spacer(Modifier.size(24.dp))
                        ChapterStart(
                            app,
                            navigator,
                            courseId,
                            startChapterId,
                            hasLesson,
                            showTryLesson = tryLesson != null && !layout.beside && !started,
                        )
                    }
                }

                if (layout.beside && tryLesson != null) {
                    Row(horizontalArrangement = Arrangement.spacedBy(48.dp)) {
                        hero(Modifier.weight(1f))
                        TryLessonCard(
                            app,
                            navigator,
                            tryLesson,
                            started,
                            Modifier.weight(1f),
                            lessonTitle = lessonTitle,
                        )
                    }
                } else {
                    hero(Modifier)
                }
            },
        )

        if (tryLesson != null && !layout.beside) {
            add(CatalogBlock("try") { TryLessonCard(app, navigator, tryLesson, started, showTitle = false, lessonTitle = lessonTitle) })
        }

        if (hasLesson) {
            add(
                CatalogBlock("lessons", trailing = layout.twoPages && chapter.objectives.isEmpty() && place.total == 1) {
                    val lessons = @Composable { modifier: Modifier -> ChapterLessons(navigator, courseId, place, modifier) }

                    if (layout.beside && chapter.objectives.isNotEmpty()) {
                        Row(horizontalArrangement = Arrangement.spacedBy(48.dp)) {
                            lessons(Modifier.weight(1f))
                            ChapterObjectives(chapter.objectives, Modifier.weight(1f))
                        }
                    } else {
                        lessons(Modifier)
                    }
                },
            )
        }

        if (chapter.objectives.isNotEmpty() && !(layout.beside && hasLesson)) {
            add(CatalogBlock("objectives", trailing = true) { ChapterObjectives(chapter.objectives) })
        }

        if (place.total > 1) {
            add(CatalogBlock("strip", trailing = true) { ChapterStrip(navigator, detail, place) })
        }

        if (layout.beside || layout.twoPages) return@buildList

        add(
            CatalogBlock("closing", trailing = true) {
                Column(Modifier.widthIn(max = COLUMN_WIDTH).padding(bottom = 24.dp)) {
                    SectionTitle(
                        stringResource(
                            if (startChapterId !=
                                null
                            ) {
                                R.string.catalog_chapter_closing
                            } else {
                                R.string.catalog_closing_start
                            },
                        ),
                    )
                    Spacer(Modifier.size(8.dp))
                    ReadingText(
                        stringResource(
                            if (startChapterId !=
                                null
                            ) {
                                R.string.catalog_chapter_closing_steps
                            } else {
                                R.string.catalog_closing_steps
                            },
                        ),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyLarge,
                    )
                    Spacer(Modifier.size(24.dp))
                    ChapterStart(app, navigator, courseId, startChapterId, hasLesson)
                }
            },
        )
    }
}

@Composable
private fun ChapterObjectives(
    objectives: List<String>,
    modifier: Modifier = Modifier,
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        SectionTitle(stringResource(R.string.catalog_what_you_learn))
        CheckLines(objectives)
    }
}

/** A chapter without lessons yet starts the plan that writes them, so its note says so instead of the visitor's. */
@Composable
private fun ChapterStart(
    app: AppContainer,
    navigator: AppNavigator,
    courseId: String,
    startChapterId: String?,
    hasLesson: Boolean,
    showTryLesson: Boolean = false,
) {
    StartActions(
        app = app,
        navigator = navigator,
        courseId = courseId,
        chapterId = startChapterId,
        showTryLesson = showTryLesson,
        note = if (hasLesson) null else stringResource(R.string.catalog_chapter_writes_lessons),
    )
}

/** The course's name over the chapter's title, as its chip, which opens the course. */
@Composable
internal fun CourseEyebrow(
    navigator: AppNavigator,
    detail: CourseDetail,
) {
    Eyebrow(
        text = detail.course.title,
        modifier =
            Modifier
                .clickable(onClickLabel = stringResource(R.string.catalog_open_course)) {
                    navigator.open(AppRoute.CatalogCourse(detail.course.id.toString()))
                },
    )
}

@Composable
private fun ChapterStrip(
    navigator: AppNavigator,
    detail: CourseDetail,
    place: ChapterPlace,
) {
    val locale = currentLocale()
    val area =
        detail.course.examplePlan
            ?.chapterAreas
            ?.firstOrNull { it.chapterId == place.chapter.id }
            ?.area
    val label = area ?: place.chapter.level.label(detail.course.audience?.value)
    val start = (place.number - 1).coerceAtMost((place.total - VISIBLE_CHAPTERS).coerceAtLeast(0))

    Column(Modifier.widthIn(max = COLUMN_WIDTH), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionTitle(stringResource(R.string.catalog_part_of, detail.course.title))
        Text(
            listOfNotNull(chapterPosition(place), label).factsLine(),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall,
        )
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            detail.chapters.drop(start).take(VISIBLE_CHAPTERS).forEachIndexed { offset, chapter ->
                val current = chapter.id == place.chapter.id
                ListRow(
                    headline = { Text(chapter.title) },
                    modifier = if (current) Modifier.semantics { selected = true } else Modifier,
                    lead = { Text(formatNumber((start + offset + 1).toDouble(), locale), style = MaterialTheme.zoonkType.data) },
                    supporting = if (current) ({ Text(stringResource(R.string.catalog_this_chapter)) }) else null,
                    highlighted = current,
                    chevronSpace = true,
                    onClick =
                        if (current) {
                            null
                        } else {
                            { navigator.open(AppRoute.CatalogChapter(chapter.id.toString(), detail.course.id.toString())) }
                        },
                )
            }
        }
    }
}

@Composable
private fun chapterPosition(place: ChapterPlace): String {
    val locale = currentLocale()
    return stringResource(
        R.string.catalog_chapter_position,
        formatNumber(place.number.toDouble(), locale),
    )
}

@Composable
internal fun ChapterLessons(
    navigator: AppNavigator,
    courseId: String,
    place: ChapterPlace,
    modifier: Modifier = Modifier,
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        val minutes = place.chapter.lessons.sumOf { it.estimatedMinutes }
        val duration = if (minutes > 0) formatTotalDuration(minutes, currentLocale()) else null
        SectionTitle(stringResource(R.string.catalog_lessons), facts = duration)
        ChapterLessonRows(navigator, courseId, place, currentLessonId = null)
    }
}

@Composable
internal fun chapterFacts(place: ChapterPlace): String {
    val locale = currentLocale()
    val lessons = place.chapter.lessons

    return listOfNotNull(
        chapterPosition(place),
        pluralStringResource(R.plurals.catalog_plan_lessons, lessons.size, lessons.size),
        formatTotalDuration(lessons.sumOf { it.estimatedMinutes }, locale),
    ).factsLine()
}

/** Main's `ChapterLessonRows`: each lesson opens its page; [currentLessonId]'s is on its tint. */
@Composable
internal fun ChapterLessonRows(
    navigator: AppNavigator,
    courseId: String,
    place: ChapterPlace,
    currentLessonId: String?,
) {
    val locale = currentLocale()
    val chapter = place.chapter

    Column(Modifier.widthIn(max = COLUMN_WIDTH).bleed(LIST_ITEM_INSET)) {
        chapter.lessons.forEachIndexed { index, lesson ->
            val lessonId = lesson.id.toString()
            val isCurrent = lessonId == currentLessonId

            ListRow(
                headline = { Text(lesson.title) },
                modifier = if (isCurrent) Modifier.semantics { selected = true } else Modifier,
                onClick =
                    if (isCurrent) {
                        null
                    } else {
                        { navigator.open(AppRoute.CatalogLesson(lessonId, chapter.id.toString(), courseId)) }
                    },
                highlighted = isCurrent,
                lead = {
                    Text(
                        formatNumber((index + 1).toDouble(), locale),
                        style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
                    )
                },
                chevronSpace = true,
            )
        }
    }
}

private const val VISIBLE_CHAPTERS = 4
