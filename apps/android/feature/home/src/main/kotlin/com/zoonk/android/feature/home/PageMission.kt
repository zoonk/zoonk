package com.zoonk.android.feature.home

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.missions.DoneOfTotal
import com.zoonk.android.feature.missions.MissionDashes
import com.zoonk.android.feature.missions.MissionRowRing
import com.zoonk.android.feature.missions.MissionStepRow
import com.zoonk.android.feature.people.OwnPageStore
import com.zoonk.android.feature.people.PersonPhoto
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.PageStep
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.api.models.PageMission
import com.zoonk.api.models.PageMissionStep
import kotlinx.coroutines.launch

/** Whose page Learn offers to fill, and where the offer is taken back. */
class PageOffer(
    val store: OwnPageStore,
    val name: String,
    val photo: String?,
)

internal class PageMissionViewModel(
    private val store: OwnPageStore,
) : ViewModel() {
    val visit = Visit()

    private val notSaved = visit.outcome<Unit>()

    /** The skip of this visit to the sheet didn't save. */
    val failed get() = notSaved.value != null

    var isSkipping by mutableStateOf(false)
        private set

    /** Learn stops offering it, which takes the row and its sheet away. */
    fun skip() {
        if (isSkipping) return
        isSkipping = true
        notSaved.clear()
        val started = visit.number
        viewModelScope.launch {
            val saved = store.skipMission()
            isSkipping = false
            if (!saved) notSaved.send(started, Unit)
        }
    }
}

/** The steps this app can open; null when none of them is left. */
internal fun PageMission.known(): PageMission? =
    copy(steps = steps.filter { it.key.step != null }).takeIf { mission -> mission.steps.any { !it.isDone } }

private val PageMissionStep.Key.step: PageStep?
    get() =
        when (this) {
            PageMissionStep.Key.WORK -> PageStep.Work
            PageMissionStep.Key.LINE -> PageStep.Line
            PageMissionStep.Key.PHOTO -> PageStep.Photo
            PageMissionStep.Key.PUBLISH -> PageStep.Publish
            PageMissionStep.Key.UNKNOWN_DEFAULT_OPEN_API -> null
        }

@Composable
private fun PageStep.label(): String =
    stringResource(
        when (this) {
            PageStep.Work -> R.string.people_step_work
            PageStep.Line -> R.string.people_step_line
            PageStep.Photo -> R.string.people_step_photo
            PageStep.Publish -> R.string.people_step_publish
        },
    )

private val PageStep.icon: Int
    get() =
        when (this) {
            PageStep.Work -> R.drawable.ic_work
            PageStep.Line -> R.drawable.ic_edit
            PageStep.Photo -> R.drawable.ic_photo_camera
            PageStep.Publish -> R.drawable.ic_send
        }

/** Main's `PageMissionRow`: filling one's own page, for as long as the read offers it. */
@Composable
internal fun PageMissionRow(
    mission: PageMission,
    offer: PageOffer,
    modifier: Modifier = Modifier,
    besideLessons: Boolean = false,
    open: () -> Unit,
) {
    val done = mission.steps.count { it.isDone }
    val next =
        mission.steps
            .firstOrNull { !it.isDone }
            ?.key
            ?.step
    ListRow(
        headline = { Text(stringResource(R.string.people_your_page)) },
        modifier = modifier,
        onClick = open,
        leadingIsGlyph = false,
        leading = {
            MissionRowRing(done, mission.steps.size, besideLessons) { size ->
                // Initials don't read at this size.
                if (offer.photo == null) {
                    Icon(
                        painterResource(R.drawable.ic_person),
                        contentDescription = null,
                        modifier = Modifier.size(size * 0.75f),
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                } else {
                    PersonPhoto(offer.name, offer.photo, size)
                }
            }
        },
        supporting = next?.let { { Text(it.label()) } },
        meta = { DoneOfTotal(done, mission.steps.size) },
    )
}

/** Main's `PageMissionSheet`: the steps, the next one marked, and the way to stop being offered them. */
@Composable
internal fun PageMissionSheet(
    mission: PageMission,
    offer: PageOffer,
    navigate: (AppRoute) -> Unit,
    onDismiss: () -> Unit,
) {
    val skips = viewModel(key = "page-mission") { PageMissionViewModel(offer.store) }
    val next = mission.steps.firstOrNull { !it.isDone }?.key
    VisitOf(skips.visit)

    TitledSheet(stringResource(R.string.people_your_page), onDismiss) {
        MissionDashes(mission.steps.count { it.isDone }, mission.steps.size)
        Column {
            mission.steps.forEach { (isDone, key) ->
                val step = key.step ?: return@forEach
                MissionStepRow(
                    label = step.label(),
                    icon = step.icon,
                    isDone = isDone,
                    isNext = key == next,
                    enabled = !skips.isSkipping,
                    onClick =
                        if (isDone) {
                            null
                        } else {
                            {
                                onDismiss()
                                navigate(AppRoute.Person(step = step))
                            }
                        },
                ) { if (!isDone) ListRowChevron() }
            }
            if (skips.failed) InlineFailure(stringResource(R.string.people_save_failed))
            TextButton(
                onClick = skips::skip,
                busy = skips.isSkipping,
                colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.onSurfaceVariant),
                edge = ButtonEdge.Start,
            ) { Text(stringResource(R.string.people_skip)) }
        }
    }
}
