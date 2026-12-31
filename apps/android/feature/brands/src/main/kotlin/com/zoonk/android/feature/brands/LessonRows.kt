package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.model.PictureArea
import com.zoonk.android.feature.session.LessonPicture
import com.zoonk.android.feature.stages.lessonCount
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.BrandCoursePicture
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.FramedPicture
import com.zoonk.android.ui.components.ProductPictureBox
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.format.languageName
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.CompanyCourse
import com.zoonk.api.models.CoverPicture
import com.zoonk.api.models.LessonCover
import java.util.UUID

internal fun CompanyCourse.route(brandSlug: String): AppRoute =
    if (isSeries) AppRoute.BrandSeries(brandSlug, slug) else AppRoute.CompanyLesson(brandSlug, slug)

internal fun PageEntry.route(brandSlug: String): AppRoute =
    when (this) {
        is PageEntry.Lesson -> lesson.route(brandSlug)
        is PageEntry.Course -> AppRoute.CatalogCourse(id.toString())
    }

internal class RowLook(
    val color: String?,
    val finished: Set<UUID>,
    val onOpen: (PageEntry) -> Unit,
)

private val COVER = 48.dp

internal fun LazyGridScope.entryRows(
    id: String,
    entries: List<PageEntry>,
    look: RowLook,
    namesProduct: Boolean = false,
) = items(entries, key = { "$id/${it.id}" }, span = { GridItemSpan(maxLineSpan) }, contentType = { "entry" }) { entry ->
    when (entry) {
        is PageEntry.Lesson -> {
            val lesson = entry.lesson
            TitleRow(
                lesson.title,
                lesson.facts(namesProduct),
                onClick = { look.onOpen(entry) },
                language = lesson.language,
                isFinished = lesson.lessons.all { it.id in look.finished },
            ) { LessonCoverPicture(lesson.cover, COVER) }
        }

        is PageEntry.Course -> {
            TitleRow(
                entry.title,
                entry.course.lessonCount?.let { lessonCount(it.toInt()) },
                onClick = { look.onOpen(entry) },
            ) { BrandCoursePicture(look.color, entry.course.imageUrl, Modifier.size(COVER)) }
        }
    }
}

/** Main's `TitleRow`: people look for its title, so that leads, and the [picture] stays small. */
@Composable
private fun TitleRow(
    title: String,
    facts: String?,
    onClick: () -> Unit,
    language: String? = null,
    isFinished: Boolean = false,
    picture: @Composable () -> Unit,
) = Row(
    Modifier.opens(onClick).fillMaxWidth(),
    horizontalArrangement = Arrangement.spacedBy(16.dp),
    verticalAlignment = Alignment.CenterVertically,
) {
    picture()
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(
            title,
            style =
                MaterialTheme.typography.titleMedium.copy(
                    fontWeight = FontWeight.SemiBold,
                    localeList = language?.let(::LocaleList),
                ),
        )
        facts?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data) }
    }
    if (isFinished) FinishedMark()
}

@Composable
private fun CompanyCourse.facts(namesProduct: Boolean): String {
    val locale = currentLocale()
    return factsLine(
        product.name.takeIf { namesProduct },
        if (isSeries) lessonCount(lessons.size) else null,
        formatDuration(minutes * 60, locale),
        if (language == locale.language) null else languageName(language, locale),
    )
}

/**
 * Main's `LessonCoverPicture`: the small square beside a lesson's title, which helps to find it again. One of our drawings,
 * or the lesson's own photo.
 */
@Composable
internal fun LessonCoverPicture(
    cover: LessonCover,
    size: Dp,
) = Box(Modifier.size(size).clearAndSetSemantics {}, contentAlignment = Alignment.Center) {
    cover.picture?.let { OwnPicture(it) } ?: LessonPicture(cover.drawing, size, outline = false)
}

@Composable
private fun OwnPicture(picture: CoverPicture) {
    val part =
        picture.frame?.let { PictureArea(it.x.toFloat(), it.y.toFloat(), it.width.toFloat(), it.height.toFloat()) } ?: PictureArea.Whole
    val width = picture.width ?: 0
    val height = picture.height ?: 0
    val shown = if (width > 0 && height > 0) part.croppedTo(1f, width.toFloat() / height) else PictureArea.Whole
    ProductPictureBox(1f, Modifier.fillMaxSize()) { FramedPicture(picture.url, alt = null, shown, Modifier.fillMaxSize()) }
}

@Composable
internal fun FinishedMark(modifier: Modifier = Modifier) {
    val label = stringResource(R.string.brands_lesson_finished)
    DoneMark(modifier.semantics { contentDescription = label })
}
