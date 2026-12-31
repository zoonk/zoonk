package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.BrandCoursePicture
import com.zoonk.android.ui.components.EmptyState
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.api.models.BrandProductSummary
import com.zoonk.api.models.CompanyCourse

/**
 * Main's `CompanyLessons`: what a page teaches, or [nothingYet] while it's nothing. One with many gets a field and a row of
 * topics, and [notFound] is what someone can do with words that find nothing. [pageName] is over the page already.
 */
internal fun LazyGridScope.companyLessons(
    finder: CourseFinder,
    look: CardLook,
    width: Dp,
    nothingYet: LazyGridScope.() -> Unit,
    pageName: String? = null,
    notFound: (@Composable () -> Unit)? = null,
) {
    if (finder.isLong) wide(key = "finder") { Box(Modifier.padding(top = 20.dp)) { CourseFinderBar(finder, width) } }
    val found = finder.found

    when {
        finder.entries.isEmpty() -> {
            nothingYet()
        }

        found.isNullOrEmpty() -> {
            if (found != null) wide(key = "none") { NothingFound(notFound) }
            everything(finder.entries, pageName, look, width)
        }

        else -> {
            found(found, look, width)
        }
    }
}

/** Main's `Found`: what's about the words someone typed, or on the topic they opened. */
private fun LazyGridScope.found(
    entries: List<PageEntry>,
    look: CardLook,
    width: Dp,
) {
    wide(key = "found") { Spacer(Modifier.padding(top = 20.dp)) }
    entryCards("found", entries, width, look, namesProduct = entries.distinctBy { it.product.id }.size > 1)
}

/** Everything a page teaches, in its own order: a part for each product, then Zoonk's own courses. */
private fun LazyGridScope.everything(
    entries: List<PageEntry>,
    pageName: String?,
    look: CardLook,
    width: Dp,
) {
    val parts =
        entries
            .filterIsInstance<PageEntry.Lesson>()
            .map { it.lesson }
            .groupBy { it.product.id }
            .values
            .toList()
    val courses = entries.filterIsInstance<PageEntry.Course>()

    parts.forEachIndexed { index, lessons ->
        val isPage = index == 0 && lessons.first().product.name == pageName
        productPart(lessons, isFirst = index == 0, isNamed = parts.size > 1 && !isPage, look, width)
    }
    if (courses.isEmpty()) return
    if (parts.isEmpty()) {
        wide(key = "courses-top") { Spacer(Modifier.padding(top = TOP)) }
    } else {
        heading("courses-title") { stringResource(R.string.brands_courses_by_zoonk) }
    }
    entryCards("courses", courses, width, look)
}

/** One product's lessons: why it's worth it, then how to use it. The page's first is large. */
private fun LazyGridScope.productPart(
    lessons: List<CompanyCourse>,
    isFirst: Boolean,
    isNamed: Boolean,
    look: CardLook,
    width: Dp,
) {
    val product = lessons.first().product
    val (howTo, why) = lessons.partition { it.isHowTo }
    val isOneList = !isFirst && howTo.size < HOW_TOS_WITH_HEADING
    val whys = if (isOneList) lessons else why
    val howTos = if (isOneList) emptyList() else howTo

    if (isNamed) heading("${product.id}/title", isProduct = true) { product.name }
    if (whys.isNotEmpty()) {
        if (!isNamed) wide(key = "${product.id}/top") { Spacer(Modifier.padding(top = TOP)) }
        lessonRows("${product.id}/why", whys, isLeading = isFirst, look, width)
    }
    if (howTos.isEmpty()) return
    heading("${product.id}/howTo-title") { stringResource(R.string.brands_how_to) }
    lessonRows("${product.id}/howTo", howTos, isLeading = isFirst && whys.isEmpty(), look, width)
}

private fun LazyGridScope.lessonRows(
    id: String,
    lessons: List<CompanyCourse>,
    isLeading: Boolean,
    look: CardLook,
    width: Dp,
) {
    val isWide = width >= LEAD_BESIDE
    val led = if (isLeading) 1 + (if (isWide) MOST_BESIDE else 0) else 0
    val rest = lessons.drop(led)

    if (isLeading) {
        wide(key = "$id/lead") { LeadingLessons(lessons.first(), lessons.subList(1, lessons.size - rest.size), look, isWide) }
        if (rest.isNotEmpty()) wide(key = "$id/gap") { Spacer(Modifier.padding(top = AFTER_LEAD)) }
    }
    entryCards(id, rest.map(PageEntry::Lesson), width, look)
}

/** A kind newer than this build is one more reason to look. */
private val CompanyCourse.isHowTo get() = kind == CompanyCourse.Kind.HOW_TO

private fun LazyGridScope.heading(
    key: String,
    isProduct: Boolean = false,
    title: @Composable () -> String,
) = wide(key = key) {
    WholeWordsText(
        title(),
        if (isProduct) MaterialTheme.typography.headlineSmall else MaterialTheme.typography.titleLarge,
        Modifier.padding(top = if (isProduct) 40.dp else 32.dp, bottom = 12.dp).semantics { heading() },
    )
}

/** Fewer than this read as one list, whichever kind each is. */
private const val HOW_TOS_WITH_HEADING = 3

private val TOP = 24.dp
private val AFTER_LEAD = 24.dp

/** Main's `lg` page: from here the next lessons stand beside the first. */
private val LEAD_BESIDE = 840.dp

@Composable
private fun NothingFound(action: (@Composable () -> Unit)?) =
    Column(Modifier.padding(top = 20.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text(
            stringResource(R.string.brands_lesson_not_found),
            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
        action?.invoke()
    }

internal fun LazyGridScope.noLessons() =
    empty { EmptyState(stringResource(R.string.brands_lessons_empty), description = null, R.drawable.ic_menu_book) }

/** Main's `ProductPictures`: what a company makes, by its real pictures. One without a picture shows its name alone. */
internal fun LazyGridScope.productPictures(
    products: List<BrandProductSummary>,
    width: Dp,
    onOpen: (BrandProductSummary) -> Unit,
) {
    val (pictured, named) = products.partition { it.imageUrl != null }
    val across = (courseColumns(width)).coerceAtLeast(2)

    wide(key = "product-pictures") {
        Column(Modifier.padding(top = TOP), verticalArrangement = Arrangement.spacedBy(20.dp)) {
            pictured.chunked(across).forEach { row -> ProductRow(row, across, onOpen) }
            named.chunked(courseColumns(width)).forEach { row -> ProductRow(row, courseColumns(width), onOpen) }
        }
    }
}

@Composable
private fun ProductRow(
    products: List<BrandProductSummary>,
    across: Int,
    onOpen: (BrandProductSummary) -> Unit,
) = Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
    products.forEach { product ->
        Box(Modifier.weight(1f)) {
            Column(Modifier.opens { onOpen(product) }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                product.imageUrl?.let { url ->
                    BrandCoursePicture(color = null, url, Modifier.fillMaxWidth().aspectRatio(CARD_RATIO))
                }
                Text(product.name, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold))
            }
        }
    }
    repeat(across - products.size) { Spacer(Modifier.weight(1f)) }
}
