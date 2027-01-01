package com.zoonk.schools.ui

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.produceState
import androidx.compose.ui.res.stringResource
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.ui.components.ListRow
import com.zoonk.schools.R
import com.zoonk.schools.api.models.FindPeopleOutputPeopleInner
import com.zoonk.schools.data.ClassesStore
import kotlinx.coroutines.delay

private const val PAUSE = 250L
private const val FEWEST = 2
const val MOST_SEARCH_LETTERS = 200

/** Keep using what the phone knows until the school answers this name at this school. */
@Composable
fun findStudents(
    store: ClassesStore,
    schoolId: String,
    typed: String,
): LoadState<List<FindPeopleOutputPeopleInner>> {
    if (typed.length < FEWEST) return LoadState.Idle
    return key(schoolId, typed) {
        val found by produceState<LoadState<List<FindPeopleOutputPeopleInner>>>(LoadState.Loading) {
            delay(PAUSE)
            value =
                when (val result = store.findStudents(schoolId, typed)) {
                    is MutationResult.Done -> LoadState.Loaded(result.value)
                    is MutationResult.Failed -> LoadState.Failed(result.error)
                    MutationResult.Obsolete -> LoadState.Idle
                }
        }
        found
    }
}

@Composable
fun FoundStudent(
    student: FindPeopleOutputPeopleInner,
    family: Boolean,
    onOpen: () -> Unit,
) {
    ListRow(
        headline = {
            Text(if (family) stringResource(R.string.school_writing_family, student.name) else student.name)
        },
        supporting = { Text(listOfNotNull(student.family, student.classes.first().name).joinToString()) },
        leading = { PersonFace(student.id, initialsOf(student.name)) },
        onClick = onOpen,
    )
}
