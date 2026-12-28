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

/** Fewer than this and a product's how-to courses share one place with the others', as on main. */
private const val OWN_LIST_COURSES = 3

/** Main's `listAcademyParts`: a company's courses on each topic, then how to use each product, then the first courses. */
@Composable
internal fun BrandCourses(
    brand: BrandProfile,
    navigate: (AppRoute) -> Unit,
) {
    val open = { course: BrandCourse -> navigate(AppRoute.BrandCourse(brand.slug, course.slug)) }

    val (howTo, ideas) = brand.ownCourses.partition { it.isHowTo }
    val topics =
        (
            brand.topics.map { topic ->
                topic.name to ideas.filter { it.topicId == topic.id }
            } + (null to ideas.filter { it.topicId == null })
        ).filter { (_, courses) -> courses.isNotEmpty() }
    val (guides, few) = howTo.groupBy { it.product }.toList().partition { (_, courses) -> courses.size >= OWN_LIST_COURSES }

    topics.forEach { (name, courses) ->
        // One topic needs no name: the page is all about it.
        CourseCards(name.takeIf { topics.size > 1 }) {
            courses.forEachIndexed { index, course ->
                if (index == 0) LeadCourse(course, brand.color, open) else SmallCourse(course, brand.color, open)
            }
        }
    }
    guides.forEach { (product, courses) -> Guide(product.name, courses, open) }

    if (few.isNotEmpty()) {
        CourseCards(stringResource(R.string.brands_get_started)) {
            few.flatMap { it.second }.forEach { SmallCourse(it, brand.color, open, eyebrow = it.product.name) }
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
    product: String,
    courses: List<BrandCourse>,
    open: (BrandCourse) -> Unit,
) = Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    PartTitle(stringResource(R.string.brands_how_to_use, product))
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
