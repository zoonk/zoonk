package com.zoonk.android.feature.people

import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.brands.NewMark
import com.zoonk.android.feature.brands.PictureRow
import com.zoonk.android.feature.brands.VerifiedMark
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.api.models.FollowedPerson
import com.zoonk.api.models.PersonSummary

/** Somebody where a page lists people, with what they do. */
@Composable
fun PersonRow(
    person: PersonSummary,
    isAmongOthers: Boolean,
    onClick: () -> Unit,
) = PictureRow(
    person.name,
    person.now?.title ?: person.line,
    mark = { PersonPhoto(person.name, person.photoUrl, companyMarkSize(PERSON_MARK)) },
    beside = { if (person.isVerified) VerifiedMark() },
    maxLines = 2,
    isAmongOthers = isAmongOthers,
    onClick = onClick,
)

/** Somebody the learner follows, with what's newest on their page and a dot until they open it. */
@Composable
fun FollowedPersonRow(
    person: FollowedPerson,
    isAmongOthers: Boolean,
    onClick: () -> Unit,
) = PictureRow(
    person.name,
    person.news?.headline() ?: person.now?.title ?: person.line,
    mark = { PersonPhoto(person.name, person.photoUrl, companyMarkSize(PERSON_MARK)) },
    beside = {
        if (person.isVerified) VerifiedMark()
        if (person.isNew) NewMark()
    },
    maxLines = 2,
    isAmongOthers = isAmongOthers,
    onClick = onClick,
)

private val PERSON_MARK = 48.dp
