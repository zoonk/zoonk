package com.zoonk.schools.room

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.StandingBuddy
import com.zoonk.android.ui.components.Belt
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.schools.R
import com.zoonk.schools.api.models.RoomToAskStudentsInner
import com.zoonk.schools.data.FEWEST_TEAMS
import com.zoonk.schools.data.MOST_TEAMS
import com.zoonk.schools.data.RoomRun
import com.zoonk.schools.data.splitTeams
import com.zoonk.schools.ui.Face
import com.zoonk.android.R as ZoonkR

/** One for each table. They're the learner's own friends, so nobody is a color or a number. */
private val TABLES = listOf(BuddyKind.Beep, BuddyKind.Noodle, BuddyKind.Zu, BuddyKind.Otto)

@Composable
private fun TableBuddy(
    table: Int,
    height: Dp,
    isHappy: Boolean = false,
) = StandingBuddy(
    BuddyLook(TABLES[table], belt = Belt.Black),
    height,
    expression = if (isHappy) BuddyExpression.Cheer else BuddyExpression.Happy,
)

/** Each table with its buddy. A tap on a student takes them to the next one. */
@Composable
internal fun PickTeams(
    students: List<RoomToAskStudentsInner>,
    teams: List<List<String>>,
    onChange: (List<List<String>>) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        FlowRow(
            Modifier.fillMaxWidth(),
            Arrangement.SpaceBetween,
            Arrangement.spacedBy(8.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            Text(stringResource(R.string.school_room_tables), style = MaterialTheme.typography.titleMedium)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                for (count in FEWEST_TEAMS..MOST_TEAMS) {
                    val said = pluralStringResource(R.plurals.school_room_table_count, count, count)
                    SelectionChip(
                        "$count",
                        selected = count == teams.size,
                        onClick = { onChange(splitTeams(count, students.map { it.enrollmentId })) },
                        Modifier.semantics { contentDescription = said },
                        role = Role.RadioButton,
                    )
                }
            }
        }
        teams.forEachIndexed { table, team ->
            Table(table) {
                FlowRow(Modifier.weight(1f), Arrangement.spacedBy(6.dp), Arrangement.spacedBy(6.dp)) {
                    team.mapNotNull { id -> students.firstOrNull { it.enrollmentId == id } }.forEach { student ->
                        Seat(student) { onChange(teams.move(student.enrollmentId, to = (table + 1) % teams.size)) }
                    }
                }
            }
        }
    }
}

private fun List<List<String>>.move(
    enrollmentId: String,
    to: Int,
) = mapIndexed { index, team -> if (index == to) team + enrollmentId else team - enrollmentId }

@Composable
private fun Table(
    table: Int,
    content: @Composable RowScope.() -> Unit,
) {
    val name = stringResource(R.string.school_room_table, table + 1)
    Surface(
        Modifier.fillMaxWidth().semantics { contentDescription = name },
        RoundedCornerShape(ZoonkRadius.xl),
        MaterialTheme.colorScheme.surfaceContainerHigh,
    ) {
        Row(Modifier.padding(12.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Box(Modifier.width(56.dp), Alignment.Center) { TableBuddy(table, 56.dp) }
            content()
        }
    }
}

@Composable
private fun Seat(
    student: RoomToAskStudentsInner,
    onMove: () -> Unit,
) {
    val label = stringResource(R.string.school_room_move, student.name.full)
    Surface(onMove, Modifier.semantics { contentDescription = label }, shape = CircleShape, color = MaterialTheme.colorScheme.surface) {
        Row(Modifier.padding(4.dp, 4.dp, 12.dp, 4.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
            Face(student.name.initials)
            Text(student.name.short, style = MaterialTheme.typography.labelLarge)
        }
    }
}

/** In a race by hands, how many of each table got it. */
@Composable
internal fun TableHands(
    run: RoomRun,
    onCount: (table: Int, count: Int) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        run.teams.forEachIndexed { table, team ->
            Table(table) {
                Text(
                    team
                        .mapNotNull { id ->
                            run.room.students
                                .firstOrNull { it.enrollmentId == id }
                                ?.name
                                ?.short
                        }.joinToString(),
                    Modifier.weight(1f),
                    MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    style = MaterialTheme.typography.bodyMedium,
                )
                val label = stringResource(R.string.school_room_table_got, table + 1)
                CountPicker(label, run.current.hands[table], team.size) { onCount(table, it) }
            }
        }
    }
}

/**
 * The tables on their way, each on its own line so none hides another. At the end the track stretches to where the furthest got, so they
 * stand at the finish with the flag, the others as far behind as they really are, and every buddy celebrates.
 */
@Composable
internal fun RaceTrack(
    places: List<Double>,
    isOver: Boolean = false,
) {
    val furthest = places.maxOrNull() ?: 0.0
    val end = if (isOver && furthest > 0) furthest else 1.0
    val height = if (isOver) 72.dp else 52.dp
    BoxWithConstraints {
        // A buddy and the flag beside it keep their room at the end of the line.
        val track = maxWidth - height - FLAG - 8.dp
        Column(verticalArrangement = Arrangement.spacedBy(if (isOver) 16.dp else 6.dp)) {
            places.forEachIndexed { table, place ->
                val said = stringResource(R.string.school_room_table_place, table + 1, formatPercent(place, currentLocale()))
                val share by animateFloatAsState((place / end).toFloat(), tween(700), label = "place")
                Column(Modifier.clearAndSetSemantics { contentDescription = said }) {
                    Row(Modifier.offset { IntOffset((track * share).roundToPx(), 0) }, Arrangement.spacedBy(8.dp), Alignment.Bottom) {
                        TableBuddy(table, height, isOver)
                        if (isOver && place == furthest && furthest > 0) {
                            Icon(painterResource(ZoonkR.drawable.ic_flag), contentDescription = null, Modifier.size(FLAG))
                        }
                    }
                    HorizontalDivider()
                }
            }
        }
    }
}

private val FLAG = 28.dp
