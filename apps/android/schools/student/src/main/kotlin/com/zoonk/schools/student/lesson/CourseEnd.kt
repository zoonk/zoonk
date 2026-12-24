package com.zoonk.schools.student.lesson

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.centeredTaskColumn
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.schools.R
import com.zoonk.schools.api.models.TakeCertificateOutput
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.student.buddy.BuddyCheer
import com.zoonk.schools.student.certificates.DrawnCertificate
import com.zoonk.schools.student.study.StudyMenu
import kotlinx.datetime.toJavaLocalDate

/** The last lesson of a course: the certificate itself is what it says. */
@Composable
internal fun CourseEnd(
    certificate: TakeCertificateOutput,
    navigator: SchoolNavigator,
    onClose: () -> Unit,
    header: @Composable RowScope.() -> Unit,
    done: @Composable () -> Unit,
    onOpen: () -> Unit,
) {
    TaskScaffold(
        onClose = onClose,
        actions = {
            header()
            StudyMenu(navigator)
        },
        bottomBar = {
            TaskActionBar {
                TaskActions { main ->
                    done()
                    Button(onClick = onOpen, modifier = main) { Text(stringResource(R.string.school_certificate_open)) }
                }
            }
        },
    ) { bars ->
        Column(
            Modifier
                .padding(bars)
                .verticalScroll(rememberBarScrollState())
                .centeredTaskColumn()
                .padding(vertical = 16.dp),
            Arrangement.spacedBy(32.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
                BuddyCheer()
                StepTitle(stringResource(R.string.school_certificate_ready))
            }
            DrawnCertificate(certificate.name, certificate.title, certificate.completedOn.toJavaLocalDate())
        }
    }
}
