package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.model.PictureArea
import com.zoonk.android.feature.stages.lessonCount
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.BrandCoursePicture
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.FramedPicture
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.ProductPictureBox
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.format.languageName
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.CompanyCourse
import com.zoonk.api.models.LessonCover
import java.util.UUID

/** What a card opens: a lesson at once, or the list of a few that go in order. */
internal fun CompanyCourse.route(brandSlug: String): AppRoute =
    if (isSeries) AppRoute.BrandSeries(brandSlug, slug) else AppRoute.CompanyLesson(brandSlug, slug)

internal fun PageEntry.route(brandSlug: String): AppRoute =
    when (this) {
        is PageEntry.Lesson -> lesson.route(brandSlug)
        is PageEntry.Course -> AppRoute.CatalogCourse(id.toString())
    }

/** What every card of a page needs to draw itself. */
internal class CardLook(
    val color: String?,
    val finished: Set<UUID>,
    val onOpen: (PageEntry) -> Unit,
)

/** How many cards share each row, so every row is full: up to [most], and the fuller rows last, since cards never grow down a page. */
internal fun shareRows(
    count: Int,
    most: Int,
): List<Int> {
    val rows = (count + most - 1) / most
    return List(rows) { row -> (count + row) / rows }
}

/** Entries in rows that fill the page. [id] tells one list of a page from another. */
internal fun LazyGridScope.entryCards(
    id: String,
    entries: List<PageEntry>,
    width: Dp,
    look: CardLook,
    /** Names each lesson's product, where the page has several and the list doesn't say. */
    namesProduct: Boolean = false,
) {
    val across = courseColumns(width)
    var start = 0
    shareRows(entries.size, across).forEachIndexed { index, size ->
        val row = entries.subList(start, start + size)
        start += size
        val top =
            when {
                index == 0 -> 0.dp
                across > 1 -> 20.dp
                else -> 4.dp
            }
        item(key = "$id/${row.first().id}", span = { GridItemSpan(maxLineSpan) }, contentType = "cards-$size") {
            Row(Modifier.padding(top = top), horizontalArrangement = Arrangement.spacedBy(24.dp)) {
                row.forEach { entry ->
                    val shape =
                        when {
                            across == 1 -> CardShape.Beside(104.dp)
                            size == 1 -> CardShape.Wide(LONE_SHARE)
                            else -> CardShape.Under
                        }
                    Box(Modifier.weight(1f)) { EntryCard(entry, look, shape, namesProduct) }
                }
            }
        }
    }
}

/** How a card holds its picture and its words. */
private sealed interface CardShape {
    /** On a phone's list, and beside a wide page's first lesson. */
    data class Beside(
        val picture: Dp,
    ) : CardShape

    data object Under : CardShape

    /** Alone across a wide page: its words stand at its picture's foot, inside one card, so no space is left empty. */
    data class Wide(
        val share: Float,
    ) : CardShape
}

@Composable
private fun EntryCard(
    entry: PageEntry,
    look: CardLook,
    shape: CardShape,
    namesProduct: Boolean = false,
    title: TextStyle = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
) {
    val picture: @Composable (Modifier) -> Unit = { size ->
        when (entry) {
            is PageEntry.Lesson -> entry.lesson.cover?.let { CoverPicture(it, size) }
            is PageEntry.Course -> BrandCoursePicture(look.color, entry.course.imageUrl, size.aspectRatio(CARD_RATIO))
        }
    }
    val words: @Composable (Modifier) -> Unit = { size ->
        when (entry) {
            is PageEntry.Lesson -> LessonWords(entry.lesson, look.finished, title, namesProduct, size)
            is PageEntry.Course -> CourseWords(entry, title, size)
        }
    }
    val onClick = { look.onOpen(entry) }

    when (shape) {
        is CardShape.Beside -> {
            Row(
                Modifier.opens(onClick),
                horizontalArrangement = Arrangement.spacedBy(16.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                picture(Modifier.width(shape.picture))
                words(Modifier.weight(1f))
            }
        }

        CardShape.Under -> {
            Column(Modifier.opens(onClick), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                picture(Modifier.fillMaxWidth())
                words(Modifier)
            }
        }

        is CardShape.Wide -> {
            OutlinedCard(onClick, Modifier.fillMaxWidth()) {
                Row(
                    Modifier.padding(12.dp),
                    horizontalArrangement = Arrangement.spacedBy(24.dp),
                    verticalAlignment = Alignment.Bottom,
                ) {
                    picture(Modifier.weight(shape.share))
                    words(Modifier.weight(1f - shape.share).padding(bottom = 12.dp))
                }
            }
        }
    }
}

/**
 * Main's `LeadingLessons`: the page's first lesson, its product large, the one thing someone sees before reading, and on a wide
 * page the next few beside it.
 */
@Composable
internal fun LeadingLessons(
    lead: CompanyCourse,
    beside: List<CompanyCourse>,
    look: CardLook,
    isWide: Boolean,
) {
    val first = PageEntry.Lesson(lead)
    when {
        !isWide -> {
            EntryCard(first, look, CardShape.Under, title = MaterialTheme.typography.titleLarge)
        }

        beside.isEmpty() -> {
            EntryCard(first, look, CardShape.Wide(LEAD_SHARE), title = MaterialTheme.typography.headlineSmall)
        }

        else -> {
            Row(horizontalArrangement = Arrangement.spacedBy(24.dp)) {
                Box(Modifier.weight(LEAD_SHARE)) {
                    EntryCard(first, look, CardShape.Under, title = MaterialTheme.typography.headlineSmall)
                }
                BoxWithConstraints(Modifier.weight(1f - LEAD_SHARE)) {
                    val shape = if (beside.size == 1) CardShape.Under else CardShape.Beside(maxWidth / 2)
                    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
                        beside.forEach { EntryCard(PageEntry.Lesson(it), look, shape) }
                    }
                }
            }
        }
    }
}

/** On a wide page, as many as the first lesson's height holds. */
internal const val MOST_BESIDE = 3

/** Main's `StillPicture`: a lesson's real picture on a card, cut to its shape. */
@Composable
internal fun CoverPicture(
    cover: LessonCover,
    modifier: Modifier,
) {
    val part =
        cover.frame?.let { PictureArea(it.x.toFloat(), it.y.toFloat(), it.width.toFloat(), it.height.toFloat()) } ?: PictureArea.Whole
    val width = cover.width ?: 0
    val height = cover.height ?: 0
    val shown = if (width > 0 && height > 0) part.croppedTo(CARD_RATIO, width.toFloat() / height) else PictureArea.Whole
    ProductPictureBox(CARD_RATIO, modifier) { FramedPicture(cover.url, alt = null, shown, Modifier.fillMaxSize()) }
}

/** What it's called, how long it takes, and a check once this device finished it. */
@Composable
private fun LessonWords(
    lesson: CompanyCourse,
    finished: Set<UUID>,
    title: TextStyle,
    namesProduct: Boolean,
    modifier: Modifier = Modifier,
) {
    val locale = currentLocale()
    val facts =
        factsLine(
            lesson.product.name.takeIf { namesProduct },
            if (lesson.isSeries) lessonCount(lesson.lessons.size) else null,
            formatDuration(lesson.minutes * 60, locale),
            if (lesson.language == locale.language) null else languageName(lesson.language, locale),
        )

    Row(modifier, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(lesson.title, style = title.copy(localeList = LocaleList(lesson.language)))
            Text(facts, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data)
        }
        if (lesson.lessons.all { it.id in finished }) FinishedMark(Modifier.padding(top = 4.dp))
    }
}

@Composable
internal fun FinishedMark(modifier: Modifier = Modifier) {
    val label = stringResource(R.string.brands_lesson_finished)
    DoneMark(modifier.semantics { contentDescription = label })
}

@Composable
private fun CourseWords(
    entry: PageEntry.Course,
    title: TextStyle,
    modifier: Modifier,
) = Column(modifier, verticalArrangement = Arrangement.spacedBy(2.dp)) {
    Text(entry.title, style = title)
    entry.course.lessonCount?.let {
        Text(lessonCount(it.toInt()), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.compact)
    }
}

internal const val CARD_RATIO = 3f / 2

/** Main's seven columns of twelve for the page's first lesson, and a third of a lesson alone in its row. */
private const val LEAD_SHARE = 7f / 12
private const val LONE_SHARE = 1f / 3
