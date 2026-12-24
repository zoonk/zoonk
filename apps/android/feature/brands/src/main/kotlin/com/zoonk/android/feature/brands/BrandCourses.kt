package com.zoonk.android.feature.brands

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.BrandCoursePicture
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.BrandCourse
import com.zoonk.api.models.BrandProfile

/** Main's `listAcademyParts`: a company's courses for each kind of customer, each followed by how to use what they have, then the first courses. */
@Composable
internal fun BrandCourses(
    brand: BrandProfile,
    navigate: (AppRoute) -> Unit,
) {
    val open = { course: BrandCourse -> navigate(AppRoute.BrandCourse(brand.slug, course.slug)) }

    val hasOneGuide = brand.shelves.sumOf { it.guides.size } == 1

    brand.shelves.forEach { shelf ->
        if (shelf.courses.isNotEmpty()) {
            // One kind of customer needs no name: the page is all for them.
            CourseCards(shelf.title.takeIf { brand.shelves.size > 1 }) {
                shelf.courses.forEachIndexed { index, course ->
                    if (index == 0) LeadCourse(course, brand.color, open) else SmallCourse(course, brand.color, open)
                }
            }
        }
        shelf.guides.forEach { guide ->
            // Where several products have a list, each one's name says enough.
            val name = guide.product.name
            Guide(if (hasOneGuide) stringResource(R.string.brands_how_to_use, name) else name, guide.courses, open)
        }
    }

    if (brand.firstCourses.isNotEmpty()) {
        CourseCards(stringResource(R.string.brands_get_started)) {
            brand.firstCourses.forEach { SmallCourse(it, brand.color, open, eyebrow = it.product.name) }
        }
    }
}

/** Main's `text-section` over a part of a company's page. */
@Composable
internal fun PartTitle(title: String) = WholeWordsText(title, MaterialTheme.typography.titleLarge, Modifier.semantics { heading() })

@Composable
private fun CourseCards(
    title: String?,
    cards: @Composable () -> Unit,
) = Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
    title?.let { PartTitle(it) }
    cards()
}

private fun Modifier.opens(onClick: () -> Unit) =
    fillMaxWidth().clip(RoundedCornerShape(ZoonkRadius.xl)).clickable(role = Role.Button, onClick = onClick)

/** A group's one large thing. */
@Composable
private fun LeadCourse(
    course: BrandCourse,
    color: String?,
    open: (BrandCourse) -> Unit,
) = Column(Modifier.opens { open(course) }, verticalArrangement = Arrangement.spacedBy(16.dp)) {
    BrandCoursePicture(color, course.imageUrl, Modifier.fillMaxWidth().aspectRatio(PICTURE_RATIO))
    CourseWords(course, MaterialTheme.typography.headlineSmall, MaterialTheme.typography.bodyLarge)
}

@Composable
private fun SmallCourse(
    course: BrandCourse,
    color: String?,
    open: (BrandCourse) -> Unit,
    eyebrow: String? = null,
) = Row(
    Modifier.opens { open(course) },
    horizontalArrangement = Arrangement.spacedBy(16.dp),
    verticalAlignment = Alignment.CenterVertically,
) {
    BrandCoursePicture(color, course.imageUrl, Modifier.size(96.dp))
    CourseWords(
        course,
        MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
        MaterialTheme.typography.bodyMedium,
        Modifier.weight(1f),
        eyebrow,
    )
    ListRowChevron()
}

@Composable
private fun CourseWords(
    course: BrandCourse,
    title: TextStyle,
    line: TextStyle,
    modifier: Modifier = Modifier,
    eyebrow: String? = null,
) {
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        eyebrow?.let { Text(it, color = quiet, style = MaterialTheme.typography.bodySmall) }
        Text(course.title, style = title)
        Text(course.line, color = quiet, style = line)
    }
}

/** A product's courses in the order someone needs them, so they're numbered instead of pictured. */
@Composable
private fun Guide(
    title: String,
    courses: List<BrandCourse>,
    open: (BrandCourse) -> Unit,
) = Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    PartTitle(title)
    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        courses.forEachIndexed { index, course ->
            if (index > 0) ListDivider()
            ListRow(
                headline = { Text(course.title) },
                lead = { RowNumber(index) },
                supporting = listRowDescription(course.line),
                onClick = { open(course) },
            )
        }
    }
}

@Composable
internal fun RowNumber(index: Int) = Text(formatNumber((index + 1).toDouble(), currentLocale()), style = MaterialTheme.zoonkType.data)

internal const val PICTURE_RATIO = 3f / 2
