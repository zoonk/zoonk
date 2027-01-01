package com.zoonk.schools.student.today

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.schools.R
import com.zoonk.schools.api.models.MissedClass
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.student.study.ReadPage
import com.zoonk.schools.student.work.ItemDoor
import com.zoonk.schools.student.work.StartButton
import com.zoonk.schools.student.work.rememberItemOpener
import com.zoonk.schools.ui.AllDone
import com.zoonk.schools.ui.BoardTiles
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.PhotoTile
import com.zoonk.schools.ui.SubjectPicture
import com.zoonk.schools.ui.readName
import java.time.LocalDate

/** What the class did on each day they weren't here, in order. What they've done since is gone from it. */
@Composable
internal fun CatchUpScreen(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val opener = rememberItemOpener(app, navigator)
    ReadPage(
        stringResource(R.string.school_today_away),
        app.today.student,
        navigator = navigator,
        bottomBar = { overview ->
            overview.day.catchUp.orEmpty().firstNotNullOfOrNull { it.items.firstOrNull() }?.let { first ->
                { TaskActions { main -> StartButton(first, opener, main) } }
            }
        },
    ) { overview ->
        val days = overview.day.catchUp.orEmpty()
        if (days.isEmpty()) AllDone(stringResource(R.string.school_today_back_with_class))
        val today = overview.today.dayNow()
        days.forEach { missed ->
            SectionHeader(formatDate(LocalDate.parse(missed.day), currentLocale(), DateStyle.Weekday, today))
            missed.classes.forEach { MissedClassRow(it, overview.languages, app) }
            if (missed.items.isNotEmpty()) {
                Doors {
                    missed.items.forEach { item ->
                        ItemDoor(
                            item,
                            overview.languages,
                            opener,
                            item.minutes?.let { stringResource(R.string.school_today_minutes, it.toInt()) },
                        )
                    }
                }
            }
        }
    }
}

/** A class with nothing to do about it: its topic, and what was on the board. */
@Composable
private fun MissedClassRow(
    missed: MissedClass,
    languages: List<String>,
    app: SchoolsContainer,
) {
    val words = missed.title ?: missed.subject.name.readName(currentLocale().language, languages)
    val photos: @Composable () -> Unit = {
        BoardTiles { tile ->
            missed.photos.forEachIndexed { index, name ->
                key(name) {
                    Box(tile.background(MaterialTheme.colorScheme.surfaceContainerHigh)) {
                        PhotoTile(app.boardPhotoUrl(missed.sessionId, name), stringResource(R.string.school_work_photo, index + 1))
                    }
                }
            }
        }
    }
    ListRow(
        headline = { Text(words) },
        leading = { SubjectPicture(missed.subject.key, 48.dp, languages) },
        footer = photos.takeIf { missed.photos.isNotEmpty() },
    )
}
