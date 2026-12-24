package com.zoonk.schools.writing

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListMyMeetingsOutputInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.MeetingsPage
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.showSchoolDay
import com.zoonk.schools.ui.showSchoolTime
import kotlinx.coroutines.launch
import java.time.ZoneId
import kotlin.time.toJavaInstant
import com.zoonk.android.R as ZoonkR

private val PAGE_WIDTH = 640.dp

/** A teacher's talks with families: who comes when, and the times still free. */
@Composable
internal fun MeetingsScreen(
    page: MeetingsPage,
    app: SchoolsContainer,
    model: MeetingsViewModel,
    onBack: () -> Unit,
) {
    val school =
        LocalPeopleHere.current.current
            ?.who
            ?.schools
            ?.firstOrNull { it.id == page.schoolId } ?: return
    val state by app.writing.meetings.collectShown()
    val scope = rememberCoroutineScope()
    val classList = remember(page) { app.classes.list(page.schoolId) }
    val classes by classList.collectShown()
    var isOffering by rememberSaveable { mutableStateOf(false) }

    VisitOf(model.visit)
    ActOn(model.notCancelled) { app.snackbars.show(R.string.school_note_not_saved) }

    ResourceScaffold(state, onBack, onRetry = { scope.launch { app.writing.meetings.refresh() } }, onGoHome = onBack) { all ->
        val times = all.filter { it.schoolId == page.schoolId }
        PageScaffold(onBack, columnWidth = PAGE_WIDTH) { bars ->
            LazyColumn(Modifier.padding(bars).centeredColumn(PAGE_WIDTH), contentPadding = pagePadding()) {
                item("title", contentType = "title") {
                    Column(Modifier.padding(bottom = 28.dp), Arrangement.spacedBy(24.dp)) {
                        PageTitleRow(stringResource(R.string.school_meetings))
                        OfferButton(isFirst = times.isEmpty(), onOffer = { isOffering = true })
                    }
                }
                val zone = ZoneId.of(school.timeZone)
                for ((day, own) in times.groupBy {
                    it.startsAt
                        .toJavaInstant()
                        .atZone(zone)
                        .toLocalDate()
                }) {
                    item(day.toString(), contentType = "day") {
                        SectionHeader(
                            showSchoolDay(own.first().startsAt.toJavaInstant(), school.timeZone, DateStyle.WeekdayDay),
                            Modifier.padding(top = 12.dp),
                        )
                    }
                    itemsIndexed(own, key = { _, time -> time.id }, contentType = { _, _ -> "time" }) { index, time ->
                        Column(Modifier.bleed(16.dp)) {
                            if (index > 0) ListDivider()
                            Time(time, school.timeZone, isBusy = model.cancelling != null, onCancel = { model.cancel(time.id) })
                        }
                    }
                }
            }
        }
    }

    if (isOffering) {
        OfferTimes(
            classes
                .value
                ?.classes
                .orEmpty()
                .map { it.id to it.name },
            school.timeZone,
            model,
            onClose = { isOffering = false },
            onOffered = {
                isOffering = false
                app.snackbars.show(R.string.school_meetings_offered)
            },
        )
    }
}

@Composable
private fun OfferButton(
    isFirst: Boolean,
    onOffer: () -> Unit,
) {
    val icon: @Composable () -> Unit = { ButtonIcon(ZoonkR.drawable.ic_add) }
    val words = stringResource(R.string.school_meetings_offer)
    if (isFirst) Button(onOffer, leadingIcon = icon) { Text(words) } else OutlinedButton(onOffer, leadingIcon = icon) { Text(words) }
}

@Composable
private fun Time(
    time: ListMyMeetingsOutputInner,
    timeZone: String,
    isBusy: Boolean,
    onCancel: () -> Unit,
) {
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant
    ListRow(
        headline = {
            Text(
                time.child ?: stringResource(R.string.school_meetings_free),
                color = if (time.child == null) quiet else MaterialTheme.colorScheme.onSurface,
            )
        },
        lead = {
            Text(
                showSchoolTime(time.startsAt.toJavaInstant(), timeZone),
                Modifier.widthIn(min = 72.dp * glyphScale()),
                color = quiet,
                style = MaterialTheme.zoonkType.data,
            )
        },
        supporting = time.takenBy?.let { { Text(it) } },
        trailing = {
            IconButton(onCancel, enabled = !isBusy) {
                Icon(painterResource(ZoonkR.drawable.ic_close), stringResource(R.string.school_meetings_take_out))
            }
        },
    )
}
