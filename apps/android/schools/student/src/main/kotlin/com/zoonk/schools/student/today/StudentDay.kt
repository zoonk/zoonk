package com.zoonk.schools.student.today

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.labelCased
import com.zoonk.schools.R
import com.zoonk.schools.api.models.DayItem
import com.zoonk.schools.api.models.OpenMyDayOutput
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.CatchUpPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SubjectPage
import com.zoonk.schools.student.buddy.PickBuddyCard
import com.zoonk.schools.student.buddy.ownBuddy
import com.zoonk.schools.student.language.LanguageCover
import com.zoonk.schools.student.work.ItemDoor
import com.zoonk.schools.student.work.Picture
import com.zoonk.schools.student.work.StartButton
import com.zoonk.schools.student.work.rememberItemOpener
import com.zoonk.schools.ui.ClassGoalLine
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.showNearDay
import com.zoonk.schools.ui.showTestDays
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate
import com.zoonk.android.R as ZoonkR

@Composable
fun ColumnScope.StudentDay(
    day: OpenMyDayOutput,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val opener = rememberItemOpener(app, navigator)
    val here = LocalPeopleHere.current
    val age =
        here.current
            ?.who
            ?.age
            ?.toInt()
    val older = age == null || age >= 13
    val language = day.speaking.firstOrNull()?.takeIf { day.top == null }
    if (age != null && age <= 7) {
        if (language != null && day.catchUp == null) {
            LanguageCover(language.subject.id, language.courseId, app, navigator)
        } else {
            YoungDay(day, opener)
        }
        return
    }
    val first = day.top ?: day.next.firstOrNull()?.takeIf { language == null }
    val today = day.dayNow()
    val locale = currentLocale()
    val due: @Composable (DayItem) -> String? = { item ->
        item.dueOn
            ?.let(LocalDate::parse)
            ?.takeIf { it >= today }
            ?.let { showTestDays(it, item.opensOn?.let(LocalDate::parse), today) }
    }
    val missed = stringResource(R.string.school_today_away)
    val days = day.catchUp?.joinToString { formatDate(LocalDate.parse(it.day), locale, DateStyle.Weekday, today) }
    val wrote = stringResource(R.string.school_today_from_teacher)
    val cards = mutableListOf<@Composable () -> Unit>()
    if (!older && here.hasLessons && ownBuddy() == null) cards.add { PickBuddyCard(app) }
    if (days != null && (first != null || language != null)) {
        cards.add { Door(missed, PictureKind.Missed, line = days) { navigator.open(CatchUpPage) } }
    }
    day.replies.forEach { item -> cards.add { ItemDoor(item, day.languages, opener, wrote, letter = true) } }
    day.due.forEach { item ->
        cards.add { ItemDoor(item, day.languages, opener, if (item.hasWords) wrote else due(item), letter = item.hasWords) }
    }
    day.tests.forEach { item ->
        cards.add {
            val line =
                when {
                    item.isAgain -> stringResource(R.string.school_today_try_again)
                    item.isMissed -> stringResource(R.string.school_today_with_teacher)
                    else -> due(item)
                }
            ItemDoor(item, day.languages, opener, line)
        }
    }
    day.events.forEach { event ->
        cards.add { Door(event.title, PictureKind.Plan, line = showNearDay(event.day.toJavaLocalDate(), today).labelCased(locale)) }
    }
    day.speaking.drop(if (language == null) 0 else 1).forEach {
        val name = it.subject.name.readName(locale.language, day.languages)
        cards.add { Door(name, PictureKind.Talk) { navigator.open(SubjectPage(it.subject.id, name)) } }
    }
    day.next.filter { it.key != first?.key }.forEach { item -> cards.add { ItemDoor(item, day.languages, opener) } }

    when {
        first != null -> {
            SchoolCover(
                first.title,
                PictureKind.Lesson,
                line = factsLine(first.subject.name.readName(locale.language, day.languages), due(first)),
                art = { first.Picture(it, day.languages) },
            ) { StartButton(first, opener, Modifier.fillMaxWidth()) }
        }

        language != null -> {
            LanguageCover(language.subject.id, language.courseId, app, navigator)
        }

        days != null -> {
            SchoolCover(missed, PictureKind.Missed, line = days) {
                CoverButton(stringResource(R.string.school_study_start)) { navigator.open(CatchUpPage) }
            }
        }

        here.hasLessons -> {
            SchoolCover(
                stringResource(R.string.school_today_all_done),
                PictureKind.Goal,
                art =
                    if (older) {
                        null
                    } else {
                        { AtFlag(it) }
                    },
            )
        }

        cards.isEmpty() -> {
            SchoolCover(stringResource(R.string.school_today_nothing_coming), PictureKind.Nothing)
        }
    }
    var expanded by rememberSaveable { mutableStateOf(false) }
    if (cards.isNotEmpty()) {
        Doors {
            if (!expanded && cards.size > 4) {
                cards.take(3).forEach { it() }
                Door(stringResource(R.string.school_look_more, cards.size - 3), art = {
                    Icon(painterResource(ZoonkR.drawable.ic_more_horiz), null, Modifier.size(it * 0.6f))
                }) { expanded = true }
            } else {
                cards.forEach { it() }
            }
        }
    }
    day.goal?.let { ClassGoalLine(it.share.toFloat(), buddies = !older, quiet = true) }
}
