package com.zoonk.schools.student.lesson

import androidx.compose.foundation.layout.RowScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.ui.components.Button
import com.zoonk.schools.R
import com.zoonk.schools.api.models.TakeCertificateOutput
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.student.certificates.DrawnCertificate
import com.zoonk.schools.student.study.EndPage
import com.zoonk.schools.student.study.StudyLabel
import kotlinx.datetime.toJavaLocalDate
import com.zoonk.android.R as ZoonkR

/** The last lesson of a course: the certificate itself is what it says. */
@Composable
internal fun CourseEnd(
    certificate: TakeCertificateOutput,
    navigator: SchoolNavigator,
    onClose: () -> Unit,
    header: @Composable RowScope.() -> Unit,
    done: @Composable () -> Unit,
    heard: Boolean,
    onOpen: () -> Unit,
) {
    EndPage(
        title = stringResource(R.string.school_certificate_ready),
        navigator = navigator,
        onClose = onClose,
        header = header,
        actions = { main ->
            done()
            Button(onClick = onOpen, modifier = main) {
                StudyLabel(stringResource(R.string.school_certificate_open), ZoonkR.drawable.ic_workspace_premium, heard)
            }
        },
    ) {
        DrawnCertificate(certificate.name, certificate.title, certificate.completedOn.toJavaLocalDate())
    }
}
