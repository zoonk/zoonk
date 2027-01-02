package com.zoonk.schools.student.today

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.FilledIconButton
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.schools.R
import com.zoonk.schools.api.models.DayItem
import com.zoonk.schools.api.models.OpenMyDayOutput
import com.zoonk.schools.audio.rememberDeviceVoice
import com.zoonk.schools.student.work.ItemOpener
import com.zoonk.schools.student.work.Picture
import com.zoonk.schools.ui.KindPicture
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.TEAM_BUDDIES
import com.zoonk.schools.ui.TeamBuddy
import com.zoonk.android.R as ZoonkR

private data class Choice(
    val key: String,
    val title: String,
    val item: DayItem? = null,
) {
    @Composable
    fun Art(
        size: Dp,
        languages: List<String>,
    ) {
        if (item == null) KindPicture(PictureKind.Plan, size) else item.Picture(size, languages)
    }
}

@Composable
internal fun AtFlag(size: Dp) {
    Row(verticalAlignment = Alignment.Bottom) {
        TEAM_BUDDIES.indices.forEach { TeamBuddy(it, size * 0.25f, isHappy = true) }
        KindPicture(PictureKind.Goal, size * 0.25f)
    }
}

@Composable
internal fun YoungDay(
    overview: OpenMyDayOutput,
    opener: ItemOpener,
) {
    val choices =
        with(overview.day) {
            val items = listOfNotNull(top) + catchUp.orEmpty().flatMap { it.items } + due + next + replies + tests
            (
                items.map {
                    Choice(
                        it.key,
                        it.title,
                        it,
                    )
                } + overview.events.map { Choice("${it.day}-${it.title}", it.title) }
            ).distinctBy { it.key }.take(4)
        }
    var selected by rememberSaveable { mutableStateOf<String?>(null) }
    val choice = choices.find { it.key == selected } ?: choices.firstOrNull()
    val title = choice?.title ?: stringResource(R.string.school_today_all_done)
    val voice = rememberDeviceVoice()
    val locale = currentLocale()
    val colors = MaterialTheme.colorScheme
    Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(24.dp), Alignment.CenterHorizontally) {
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(28.dp, Alignment.CenterHorizontally),
            verticalArrangement = Arrangement.spacedBy(24.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                Modifier
                    .widthIn(max = 376.dp)
                    .fillMaxWidth()
                    .aspectRatio(1f)
                    .background(colors.tertiary.copy(alpha = 0.14f), MaterialTheme.shapes.extraLarge)
                    .semantics {
                        liveRegion = LiveRegionMode.Polite
                        contentDescription = title
                    },
                contentAlignment = Alignment.Center,
            ) {
                if (choice == null) AtFlag(240.dp) else choice.Art(212.dp, overview.languages)
                OutlinedIconButton(
                    { voice.say(title, locale) },
                    Modifier.align(Alignment.TopEnd).padding(12.dp).size(56.dp),
                    shape = CircleShape,
                ) {
                    Icon(painterResource(ZoonkR.drawable.ic_volume_up), stringResource(R.string.school_read_hear, title))
                }
            }
            choice?.item?.takeIf { it.isOpen }?.let { item ->
                FilledIconButton({ opener.open(item) }, Modifier.size(96.dp).clip(CircleShape), busy = opener.isOpening(item)) {
                    Icon(
                        painterResource(ZoonkR.drawable.ic_play_arrow_filled),
                        stringResource(R.string.school_study_start),
                        Modifier.size(48.dp),
                    )
                }
            }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            for (other in choices.filter { it != choice }) {
                Box(
                    Modifier
                        .size(80.dp)
                        .clip(MaterialTheme.shapes.large)
                        .background(colors.surfaceContainerHigh)
                        .clickable(role = Role.Button) {
                            selected = other.key
                            voice.say(other.title, locale)
                        }.semantics { contentDescription = other.title },
                    Alignment.Center,
                ) { other.Art(52.dp, overview.languages) }
            }
        }
    }
}
