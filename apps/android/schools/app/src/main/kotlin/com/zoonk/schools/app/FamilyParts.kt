package com.zoonk.schools.app

import androidx.compose.runtime.Composable
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import com.zoonk.schools.family.AboutChild
import com.zoonk.schools.family.AskedQuestion
import com.zoonk.schools.family.ChildPage
import com.zoonk.schools.family.FamilyQuestions
import com.zoonk.schools.family.ReportPage
import com.zoonk.schools.family.isAsked
import com.zoonk.schools.family.takesOwnWords
import com.zoonk.schools.messages.AskedInTalk
import com.zoonk.schools.messages.TalkPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.today.FamilyOnToday
import com.zoonk.schools.ui.LocalPeopleHere

/** Every school of whoever these screens are for. */
@Composable
internal fun schoolsHere(): List<WhoAmIOutputSchoolsInner> =
    LocalPeopleHere.current.current
        ?.who
        ?.schools
        .orEmpty()

internal fun SchoolNavigator.openTalk(deliveryId: String) = open(TalkPage(deliveryId))

/** What a family answers and opens from their day. */
internal fun familyOnToday(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) = FamilyOnToday(
    questions = { FamilyQuestions(app, it, navigator::openTalk) },
    onAway = { navigator.open(ChildPage(it, away = true)) },
    onOpenChild = { navigator.open(ChildPage(it)) },
    child = { child, asked -> AboutChild(app, child, asked, navigator, navigator::openTalk, isOnToday = true) },
)

/** A question of the school's, answered in full inside its talk. */
internal fun askedInTalk(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) = AskedInTalk(
    asks = { isAsked(it.kind) },
    hasOwnField = { takesOwnWords(it.kind) },
    content = { asked, onNext ->
        AskedQuestion(app, asked.deliveryId, onOpenReport = { navigator.open(ReportPage(it.toString())) }, onNext)
    },
)
