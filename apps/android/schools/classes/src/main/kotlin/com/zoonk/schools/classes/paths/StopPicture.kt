package com.zoonk.schools.classes.paths

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.api.models.LessonIcon
import com.zoonk.schools.R
import com.zoonk.schools.api.models.FoundStop
import com.zoonk.schools.api.models.PathStop
import com.zoonk.schools.ui.KindPicture
import com.zoonk.schools.ui.PictureKind
import com.zoonk.android.R as ZoonkR

/** One activity of a path as it's drawn, given or not. */
internal data class ShownStop(
    val key: String,
    val title: String,
    val isPractice: Boolean,
    val picture: LessonIcon?,
    val state: FoundStop.State = FoundStop.State.READY,
    val isDone: Boolean = false,
)

internal fun FoundStop.shown() = ShownStop(key, title, kind == FoundStop.Kind.PRACTICE, picture, state)

internal fun PathStop.shown() = ShownStop(assignmentId, title, kind == PathStop.Kind.PRACTICE, picture, isDone = isDone)

/** What an activity of a path is, in a word. */
@Composable
internal fun stopKind(isPractice: Boolean): String =
    stringResource(if (isPractice) R.string.school_path_practice else R.string.school_path_lesson)

/** What TalkBack says of an activity, which the picture and its marks say to everybody else. */
@Composable
private fun ShownStop.said(): String =
    listOfNotNull(
        "${stopKind(isPractice)}: $title",
        if (isDone) stringResource(R.string.school_attendance_done) else null,
        when (state) {
            FoundStop.State.MISSING -> stringResource(R.string.school_path_not_made)
            FoundStop.State.MAKING -> stringResource(R.string.school_path_being_made)
            else -> null
        },
    ).joinToString()

private val SIDE = 64.dp

/** How far its marks stand out of it. */
private val OUT = 6.dp

/** One activity by what it's about, with the mark of how it's done in its corner. Without color nobody wrote it yet. */
@Composable
internal fun StopPicture(
    stop: ShownStop,
    size: Dp = SIDE,
    /** What TalkBack says of it. Null where its name is beside it. */
    said: String? = null,
    onOpen: (() -> Unit)? = null,
) {
    val colors = MaterialTheme.colorScheme
    Box(Modifier.size(size)) {
        Box(
            Modifier
                .size(size)
                .clip(RoundedCornerShape(ZoonkRadius.xl))
                .background(colors.surfaceContainerHigh.copy(alpha = 0.7f))
                .then(
                    when {
                        said == null -> {
                            Modifier
                        }

                        onOpen == null -> {
                            Modifier.clearAndSetSemantics { contentDescription = said }
                        }

                        else -> {
                            Modifier.clickable(role = Role.Button, onClick = onOpen).semantics { contentDescription = said }
                        }
                    },
                ),
            Alignment.Center,
        ) {
            KindPicture(
                if (stop.isPractice) PictureKind.Practice else PictureKind.Lesson,
                size * 0.68f,
                stop.picture,
                unwritten = stop.state != FoundStop.State.READY,
            )
        }
        Box(
            Modifier
                .align(Alignment.BottomEnd)
                .offset(OUT, OUT)
                .size(28.dp)
                .background(colors.surface, CircleShape)
                .border(1.dp, colors.outlineVariant, CircleShape),
            Alignment.Center,
        ) {
            if (stop.state == FoundStop.State.MAKING) {
                CircularProgressIndicator(Modifier.size(16.dp), color = colors.onSurfaceVariant, strokeWidth = 2.dp)
            } else {
                StopIcon(if (stop.isPractice) ZoonkR.drawable.ic_extension else ZoonkR.drawable.ic_menu_book)
            }
        }
        if (stop.isDone) {
            Box(
                Modifier
                    .align(Alignment.TopStart)
                    .offset(-OUT, -OUT)
                    .size(20.dp)
                    .background(colors.tertiary, CircleShape),
                Alignment.Center,
            ) { Icon(painterResource(ZoonkR.drawable.ic_check), null, Modifier.size(14.dp), colors.surface) }
        }
    }
}

@Composable
private fun StopIcon(
    @DrawableRes icon: Int,
) = Icon(painterResource(icon), contentDescription = null, Modifier.size(16.dp), MaterialTheme.colorScheme.onSurface)

/** A path's activities in the order they're done. It wraps, so a long one is never cut. */
@Composable
internal fun StopChain(
    stops: List<ShownStop>,
    /** Opens what they did. Left out, they're only pictures. */
    onOpen: ((ShownStop) -> Unit)? = null,
) {
    FlowRow(
        Modifier.padding(start = OUT, top = OUT, end = OUT, bottom = OUT),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        stops.forEachIndexed { index, stop ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                if (index > 0) ListRowChevron()
                StopPicture(stop, said = stop.said(), onOpen = onOpen?.let { { it(stop) } })
            }
        }
    }
}
