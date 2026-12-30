package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.stages.lessonCount
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.BrandCoursePicture
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.BrandCourse

/** A company's course on its own page, or one of Zoonk's in the catalog. */
internal fun BrandCourse.route(brandSlug: String): AppRoute =
    if (byZoonk) AppRoute.CatalogCourse(id.toString()) else AppRoute.BrandCourse(brandSlug, slug)

/** A course as a page lists it: [group] is its topic or its product where the list doesn't say, [step] its place among courses taken in order. */
internal data class ListedCourse(
    val course: BrandCourse,
    val group: String? = null,
    val step: Int? = null,
)

/**
 * Courses as [across] cards side by side. [id] tells one list of a page from another: a product's page can list a course under
 * two of its uses. [isBesideTitle] leaves the grid's first column to the title they follow.
 */
internal fun LazyGridScope.courseCards(
    id: String,
    courses: List<ListedCourse>,
    color: String?,
    across: Int,
    isBesideTitle: Boolean = false,
    onOpen: (BrandCourse) -> Unit,
) = courses.forEachIndexed { index, listed ->
    if (isBesideTitle && index > 0 && index % across == 0) item(key = "$id/blank-$index", contentType = "blank") { Spacer(Modifier) }
    item(key = "$id/${listed.course.id}", contentType = "course") {
        CourseCard(
            listed,
            color,
            isUnderPicture = across > 1,
            Modifier.padding(
                top =
                    if (index < across) {
                        0.dp
                    } else if (across > 1) {
                        20.dp
                    } else {
                        4.dp
                    },
            ),
        ) { onOpen(listed.course) }
    }
}

/** Main's `CourseCard`: a course beside its picture on a phone, under it where there's room for more than one across. */
@Composable
private fun CourseCard(
    listed: ListedCourse,
    color: String?,
    isUnderPicture: Boolean,
    modifier: Modifier,
    onClick: () -> Unit,
) {
    val card = modifier.opens(onClick)
    val image = listed.course.imageUrl

    if (isUnderPicture) {
        Column(card, verticalArrangement = Arrangement.spacedBy(12.dp)) {
            BrandCoursePicture(color, image, Modifier.fillMaxWidth().aspectRatio(PICTURE_RATIO))
            CourseWords(listed)
        }
    } else {
        Row(card, horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            BrandCoursePicture(color, image, Modifier.size(width = 104.dp, height = 72.dp))
            CourseWords(listed, Modifier.weight(1f))
        }
    }
}

@Composable
private fun CourseWords(
    listed: ListedCourse,
    modifier: Modifier = Modifier,
) {
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant
    val number = MaterialTheme.zoonkType.data.toSpanStyle()
    val step = listed.step?.let { formatNumber(it.toDouble(), currentLocale()) }
    val facts = factsLine(listed.group, listed.course.lessonCount?.let { lessonCount(it.toInt()) })

    Column(modifier, verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(
            buildAnnotatedString {
                step?.let { withStyle(number.merge(SpanStyle(color = quiet))) { append("$it  ") } }
                append(listed.course.title)
            },
            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
        )
        if (facts.isNotEmpty()) Text(facts, color = quiet, style = MaterialTheme.zoonkType.compact)
    }
}

internal const val PICTURE_RATIO = 3f / 2
