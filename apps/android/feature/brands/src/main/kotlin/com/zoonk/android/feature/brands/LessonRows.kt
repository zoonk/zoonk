package com.zoonk.android.feature.brands

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.model.PictureArea
import com.zoonk.android.feature.stages.lessonCount
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.BrandCoursePicture
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.FramedPicture
import com.zoonk.android.ui.components.MeterPart
import com.zoonk.android.ui.components.MeterParts
import com.zoonk.android.ui.components.ProductPictureBox
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.format.languageName
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.CompanyCourse
import com.zoonk.api.models.CoverPicture
import com.zoonk.api.models.LessonCover
import java.util.UUID
import kotlin.time.Duration.Companion.minutes

internal fun CompanyCourse.route(brandSlug: String): AppRoute =
    if (isCourse) AppRoute.CompanyCourse(brandSlug, slug) else AppRoute.CompanyLesson(brandSlug, slug)

internal fun PageEntry.route(brandSlug: String): AppRoute =
    when (this) {
        is PageEntry.Company -> lesson?.let { AppRoute.CompanyLesson(brandSlug, course.slug, it.slug) } ?: course.route(brandSlug)
        is PageEntry.Course -> AppRoute.CatalogCourse(id.toString())
    }

internal class RowLook(
    val color: String?,
    val finished: Set<UUID>,
    val onOpen: (PageEntry) -> Unit,
)

private val PHOTO = 48.dp
private val ICON = 24.dp
private val ICON_AMONG_PHOTOS = 28.dp

/** Over and under a title beside an icon, so its row is as tall as a touch needs. */
private val ICON_ROW_ROOM = 4.dp

private val PageEntry.hasPhoto get() = this !is PageEntry.Company || course.cover.picture != null

/** A lesson can be in two courses, and a search finds it in both. */
private val PageEntry.key get() = if (this is PageEntry.Company) "${course.id}/$id" else "$id"

internal fun LazyGridScope.entryRows(
    id: String,
    entries: List<FoundEntry>,
    look: RowLook,
    namesProduct: Boolean = false,
) {
    val hasPhotos = entries.any { it.entry.hasPhoto }
    items(entries, key = { "$id/${it.entry.key}" }, contentType = { "entry" }) { (entry, line) ->
        when (entry) {
            is PageEntry.Company -> {
                val lessons = entry.lesson?.let(::listOf) ?: entry.course.lessons
                TitleRow(
                    entry.title,
                    entry.facts(lessons.size, namesProduct),
                    hasPhotos,
                    onClick = { look.onOpen(entry) },
                    language = entry.course.language,
                    isFinished = lessons.all { it.id in look.finished },
                    line = line,
                ) { LessonCoverPicture(entry.course.cover, PHOTO, if (hasPhotos) ICON_AMONG_PHOTOS else ICON, hasPhotos) }
            }

            is PageEntry.Course -> {
                TitleRow(
                    entry.title,
                    entry.course.lessonCount?.let { lessonCount(it.toInt()) },
                    hasPhotos,
                    onClick = { look.onOpen(entry) },
                ) { BrandCoursePicture(look.color, entry.course.imageUrl, Modifier.size(PHOTO)) }
            }
        }
    }
}

/** As many whole titles side by side as fit (main's `COLUMNS_CLASS`). */
internal fun titleColumns(width: Dp): Int =
    when {
        width < 768.dp -> 1
        width < 1280.dp -> 2
        else -> 3
    }

internal fun LazyGridScope.courseRows(
    id: String,
    courses: List<PageEntry.Company>,
    look: RowLook,
) = items(courses, key = { "$id/${it.id}" }, contentType = { "course" }) { entry ->
    CourseRow(entry.course, look.finished, onClick = { look.onOpen(entry) })
}

/** Main's `CompanyCourseRow`: a course is a bigger thing than a lesson, so its row says what someone has by the end of it. */
@Composable
private fun CourseRow(
    course: CompanyCourse,
    finished: Set<UUID>,
    onClick: () -> Unit,
) {
    val progress = remember(course, finished) { CourseProgress(course, finished) }
    val languages = LocaleList(course.language)
    val style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Medium, localeList = languages)
    val muted = MaterialTheme.colorScheme.onSurfaceVariant

    Row(
        Modifier.opens(onClick).fillMaxWidth().padding(vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Box(Modifier.heightIn(min = with(LocalDensity.current) { style.lineHeight.toDp() }), contentAlignment = Alignment.Center) {
            LessonCoverPicture(course.cover, PHOTO, ICON)
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(course.title, style = style)
            course.line?.let { Text(it, color = muted, style = MaterialTheme.typography.bodyLarge.copy(localeList = languages)) }
            FlowRow(
                Modifier.heightIn(min = 20.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                // Someone tells by it whether the course is for them, such as "No code needed".
                val need = course.needs?.takeIf { it.length <= SHORT_NEED }
                need?.let { Text(it, style = MaterialTheme.typography.bodyMedium.copy(localeList = languages)) }
                Text(courseFacts(course), color = muted, style = MaterialTheme.zoonkType.data)
                if (progress.next == null) {
                    FinishedMark()
                } else if (progress.isStarted) {
                    CourseMeter(progress, Modifier.width(112.dp))
                }
            }
        }
    }
}

/** A longer one is for the course's own page. */
private const val SHORT_NEED = 32

/** How much there is to it. */
@Composable
internal fun courseFacts(course: CompanyCourse): String =
    factsLine(
        lessonCount(course.lessons.size),
        formatDuration(course.minutes.minutes.inWholeSeconds, currentLocale()),
    )

/** A course's parts, each filled as far as someone is in it. TalkBack skips it: the words beside it say the same. */
@Composable
internal fun CourseMeter(
    progress: CourseProgress,
    modifier: Modifier = Modifier,
) {
    val done = MaterialTheme.colorScheme.tertiary
    MeterParts(progress.parts.map { MeterPart(MeterPart.Fill.Solid(done, it)) }, modifier)
}

/**
 * Main's `TitleRow`: people look for its title, so that leads. In a list with a photo, every row has a photo's room, so the
 * titles start on one edge.
 */
@Composable
private fun TitleRow(
    title: String,
    facts: String?,
    hasPhotos: Boolean,
    onClick: () -> Unit,
    language: String? = null,
    isFinished: Boolean = false,
    /** What it says that a search was for. */
    line: String? = null,
    picture: @Composable () -> Unit,
) {
    val languages = language?.let(::LocaleList)
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val style = MaterialTheme.typography.titleMedium.copy(localeList = languages)
    val firstLine = Modifier.heightIn(min = with(LocalDensity.current) { style.lineHeight.toDp() })

    Row(
        Modifier.opens(onClick).fillMaxWidth().padding(vertical = if (hasPhotos) 0.dp else ICON_ROW_ROOM),
        horizontalArrangement = Arrangement.spacedBy(if (hasPhotos) 16.dp else 14.dp),
        verticalAlignment = if (hasPhotos) Alignment.CenterVertically else Alignment.Top,
    ) {
        Box(firstLine, contentAlignment = Alignment.Center) { picture() }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(title, style = style)
            line?.let {
                Text(
                    it,
                    color = muted,
                    overflow = TextOverflow.Ellipsis,
                    maxLines = 2,
                    style = MaterialTheme.typography.bodyLarge.copy(localeList = languages),
                )
            }
            facts?.let { Text(it, color = muted, style = MaterialTheme.zoonkType.data) }
        }
        if (isFinished) Box(firstLine, contentAlignment = Alignment.Center) { FinishedMark() }
    }
}

@Composable
private fun PageEntry.Company.facts(
    lessons: Int,
    namesProduct: Boolean,
): String? {
    val locale = currentLocale()
    return factsLine(
        product.name.takeIf { namesProduct },
        course.title.takeIf { lesson != null },
        if (lessons > 1) lessonCount(lessons) else null,
        if (course.language == locale.language) null else languageName(course.language, locale),
    ).ifEmpty { null }
}

/**
 * Main's `LessonCoverPicture`: what helps to find a lesson again beside its title. A thin icon in the title's ink, or the
 * lesson's own photo. [isAmongPhotos] gives an icon a photo's room.
 */
@Composable
internal fun LessonCoverPicture(
    cover: LessonCover,
    photo: Dp,
    icon: Dp,
    isAmongPhotos: Boolean = false,
) {
    val picture = cover.picture
    val tile = Modifier.background(MaterialTheme.colorScheme.surfaceContainerHigh, RoundedCornerShape(ZoonkRadius.xl))

    Box(
        Modifier
            .size(if (picture != null || isAmongPhotos) photo else icon)
            .then(if (picture == null && isAmongPhotos) tile else Modifier)
            .clearAndSetSemantics {},
        contentAlignment = Alignment.Center,
    ) {
        if (picture != null) OwnPicture(picture) else cover.icon?.let { ThinIcon(it, Modifier.size(icon)) }
    }
}

private const val GRID = 24f

@Composable
private fun ThinIcon(
    line: String,
    modifier: Modifier,
) {
    val icon =
        remember(line) {
            ImageVector
                .Builder(defaultWidth = ICON, defaultHeight = ICON, viewportWidth = GRID, viewportHeight = GRID)
                .addPath(
                    addPathNodes(line),
                    stroke = SolidColor(Color.Black),
                    strokeLineWidth = 1.5f,
                    strokeLineCap = StrokeCap.Round,
                    strokeLineJoin = StrokeJoin.Round,
                ).build()
        }
    Icon(icon, contentDescription = null, modifier, tint = MaterialTheme.colorScheme.onSurface)
}

/** The part of it its screen shows. */
internal val CoverPicture.area: PictureArea
    get() = frame?.let { PictureArea(it.x.toFloat(), it.y.toFloat(), it.width.toFloat(), it.height.toFloat()) } ?: PictureArea.Whole

/** All of it, as its width over its height. */
internal val CoverPicture.ratio: Float?
    get() {
        val (wide, tall) = (width ?: 0) to (height ?: 0)
        return if (wide > 0 && tall > 0) wide.toFloat() / tall else null
    }

@Composable
private fun OwnPicture(picture: CoverPicture) {
    val shown = picture.ratio?.let { picture.area.croppedTo(1f, it) } ?: PictureArea.Whole
    ProductPictureBox(1f, Modifier.fillMaxSize()) { FramedPicture(picture.url, alt = null, shown, Modifier.fillMaxSize()) }
}

@Composable
internal fun FinishedMark(modifier: Modifier = Modifier) {
    val label = stringResource(R.string.brands_lesson_finished)
    DoneMark(modifier.semantics { contentDescription = label })
}
