package com.zoonk.schools.classes

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.bleed
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeClassOutput
import com.zoonk.schools.api.models.SeeClassWorkOutputWorkInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.PilePage
import com.zoonk.schools.navigation.RoomPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.android.R as ZoonkR

/** The class's tests a phone still has something to do for: a pile to read, or cards to hold up. The rest is on the web. */
@Composable
internal fun TestsToRead(
    seen: SeeClassOutput,
    page: ClassPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val resource = remember(page.classId) { app.tests.work(page.classId) }
    val state by resource.collectShown()
    // Somebody with two jobs here may give work in one subject and only see another's.
    val gives = seen.subjects.filter { it.mayGiveWork }.map { it.id }
    val tests =
        state.value
            ?.work
            .orEmpty()
            .filter { it.classSubjectId in gives && it.done < it.of }
    val toDo = tests.filter { it.way == SeeClassWorkOutputWorkInner.Way.PAPER || it.way == SeeClassWorkOutputWorkInner.Way.CARDS }
    if (toDo.isEmpty()) return
    Column(Modifier.bleed(16.dp)) {
        toDo.forEachIndexed { index, test ->
            if (index > 0) ListDivider()
            val isPaper = test.way == SeeClassWorkOutputWorkInner.Way.PAPER
            ListRow(
                headline = { Text(test.title) },
                onClick = {
                    navigator.open(
                        if (isPaper) PilePage(test.id, test.title) else RoomPage(page.classId, page.name, test.classSubjectId, test.id),
                    )
                },
                leading = { MarkIcon(if (isPaper) ZoonkR.drawable.ic_photo_camera else R.drawable.ic_qr_code_scanner) },
                supporting = { Text(stringResource(if (isPaper) R.string.school_tests_read else R.string.school_tests_ask_cards)) },
                meta = {
                    val said = stringResource(R.string.school_tests_did_it, test.done, test.of)
                    Meter(test.done.toFloat() / test.of, Modifier.width(56.dp), contentDescription = said)
                },
            )
        }
    }
}
