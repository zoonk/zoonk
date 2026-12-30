package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.TrackBarEdge
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.api.models.CompanyCourse
import kotlinx.coroutines.launch
import java.util.UUID

/**
 * Main's `SeriesScreen`: a few lessons that go in order. The address of a single one plays it over its company's page, and one
 * that left the page opens what the company has instead, since its address may be on a printed poster.
 */
@Composable
fun BrandSeriesScreen(
    route: AppRoute.BrandSeries,
    app: AppContainer,
    navigator: AppNavigator,
) {
    // Its first lesson answers to its address in any language, and says what's in the whole of it.
    val first = app.brands.lesson[PageLessonAddress(route.brandSlug, route.slug, place = 1, currentLocale().language)]
    val state by first.collectShown()
    val finished by app.finishedLessons.ids.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val course = (state as? LoadState.Loaded)?.value?.course

    if (course?.isSeries == false || state == LoadState.Failed(ApiError.NotFound)) {
        LaunchedEffect(Unit) {
            navigator.back()
            navigator.open(AppRoute.Brand(route.brandSlug))
            course?.let { navigator.open(it.route(route.brandSlug)) }
        }
        return
    }

    ResourceScaffold(
        state,
        onBack = { navigator.back() },
        onRetry = { scope.launch { first.refresh() } },
        onGoHome = { navigator.showRoot(AppTab.Learn) },
    ) { lesson ->
        SeriesPage(lesson.course, finished, onBack = { navigator.back() }) { place ->
            navigator.open(AppRoute.CompanyLesson(route.brandSlug, lesson.course.slug, place))
        }
    }
}

@Composable
internal fun SeriesPage(
    course: CompanyCourse,
    finished: Set<UUID>,
    onBack: () -> Unit,
    onOpen: (place: Int) -> Unit,
) = PageScaffold(
    onBack = onBack,
    title = { Text(course.title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
) { padding ->
    val scroll = rememberScrollState()
    TrackBarEdge(scroll)
    BeforeFold(Modifier.padding(padding)) { beforeFold ->
        BoxWithConstraints(beforeFold.fillMaxSize().verticalScroll(scroll)) {
            val cover: @Composable (Modifier) -> Unit = { size -> course.cover?.let { CoverPicture(it, size) } }
            if (maxWidth >= PICTURE_BESIDE) {
                Row(
                    Modifier.centeredColumn(WIDE_COLUMN).padding(pagePadding()),
                    horizontalArrangement = Arrangement.spacedBy(56.dp),
                ) {
                    cover(Modifier.weight(1f))
                    SeriesLessons(course, finished, onOpen, Modifier.weight(1f))
                }
            } else {
                Column(
                    Modifier.centeredColumn(BRAND_COLUMN_WIDTH).padding(pagePadding()),
                    verticalArrangement = Arrangement.spacedBy(24.dp),
                ) {
                    cover(Modifier.fillMaxWidth())
                    SeriesLessons(course, finished, onOpen)
                }
            }
        }
    }
}

/** Main's `lg` page, whose list stands beside its picture. */
private val PICTURE_BESIDE = 840.dp
private val WIDE_COLUMN = 960.dp

@Composable
private fun SeriesLessons(
    course: CompanyCourse,
    finished: Set<UUID>,
    onOpen: (place: Int) -> Unit,
    modifier: Modifier = Modifier,
) = Column(modifier, verticalArrangement = Arrangement.spacedBy(24.dp)) {
    PageTitleRow(course.title)
    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        course.lessons.forEachIndexed { index, lesson ->
            if (index > 0) ListDivider()
            ListRow(
                headline = { Text(lesson.title, style = MaterialTheme.typography.bodyLarge) },
                headlineStyle = MaterialTheme.typography.bodyLarge,
                onClick = { onOpen(index + 1) },
                lead = { RowNumber(index) },
                trailing = if (lesson.id in finished) ({ FinishedMark() }) else null,
                chevron = true,
            )
        }
    }
}
