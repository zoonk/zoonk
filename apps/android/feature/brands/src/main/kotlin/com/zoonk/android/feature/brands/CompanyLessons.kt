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

internal fun LazyGridScope.companyLessons(
    finder: CourseFinder,
    look: RowLook,
    width: Dp,
    nothingYet: LazyGridScope.() -> Unit,
    pageName: String?,
    notFound: @Composable () -> Unit,
) {
    if (finder.isLong) wide(key = "finder") { Box(Modifier.padding(top = 20.dp)) { CourseFinderBar(finder, width) } }
    val found = finder.found

    when {
        finder.entries.isEmpty() -> {
            nothingYet()
        }

        found.isNullOrEmpty() -> {
            if (found != null) wide(key = "none") { NothingFound(notFound) }
            everything(finder.entries, pageName, look)
        }

        else -> {
            found(found, look)
        }
    }
}

internal fun LazyGridScope.productLessons(
    entries: List<PageEntry>,
    look: RowLook,
    nothingYet: LazyGridScope.() -> Unit,
) = if (entries.isEmpty()) nothingYet() else everything(entries, pageName = null, look)

private fun LazyGridScope.found(
    entries: List<PageEntry>,
    look: RowLook,
) {
    wide(key = "found") { Spacer(Modifier.padding(top = 20.dp)) }
    entryRows("found", entries, look, namesProduct = entries.distinctBy { it.product.id }.size > 1)
}

private fun LazyGridScope.everything(
    entries: List<PageEntry>,
    pageName: String?,
    look: RowLook,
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
        productPart(lessons, isFirst = index == 0, isNamed = parts.size > 1 && !isPage, look)
    }
    if (courses.isEmpty()) return
    if (parts.isEmpty()) {
        wide(key = "courses-top") { Spacer(Modifier.padding(top = TOP)) }
    } else {
        heading("courses-title") { stringResource(R.string.brands_courses_by_zoonk) }
    }
    entryRows("courses", courses, look)
}

private fun LazyGridScope.productPart(
    lessons: List<CompanyCourse>,
    isFirst: Boolean,
    isNamed: Boolean,
    look: RowLook,
) {
    val product = lessons.first().product
    val (howTo, why) = lessons.partition { it.isHowTo }
    val isAllHowTo = isNamed && why.isEmpty()
    val isOneList = isAllHowTo || (!isFirst && howTo.size < HOW_TOS_WITH_HEADING)
    val whys = if (isOneList) lessons else why
    val howTos = if (isOneList) emptyList() else howTo

    if (isNamed) heading("${product.id}/title", isProduct = true) { product.name }
    if (whys.isNotEmpty()) {
        if (!isNamed) wide(key = "${product.id}/top") { Spacer(Modifier.padding(top = TOP)) }
        entryRows("${product.id}/why", whys.map(PageEntry::Lesson), look)
    }
    if (howTos.isEmpty()) return
    heading("${product.id}/howTo-title") { stringResource(R.string.brands_how_to) }
    entryRows("${product.id}/howTo", howTos.map(PageEntry::Lesson), look)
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
        MaterialTheme.typography.titleLarge,
        Modifier.padding(top = if (isProduct) 40.dp else 32.dp, bottom = 12.dp).semantics { heading() },
    )
}

private const val HOW_TOS_WITH_HEADING = 3

private val TOP = 24.dp

private const val PRODUCT_RATIO = 3f / 2

@Composable
private fun NothingFound(action: @Composable () -> Unit) =
    Column(Modifier.padding(top = 20.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text(
            stringResource(R.string.brands_lesson_not_found),
            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
        action()
    }

internal fun LazyGridScope.noLessons() =
    empty { EmptyState(stringResource(R.string.brands_lessons_empty), description = null, R.drawable.ic_menu_book) }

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
                    BrandCoursePicture(color = null, url, Modifier.fillMaxWidth().aspectRatio(PRODUCT_RATIO))
                }
                Text(product.name, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold))
            }
        }
    }
    repeat(across - products.size) { Spacer(Modifier.weight(1f)) }
}
