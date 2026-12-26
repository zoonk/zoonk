package com.zoonk.schools.student.lesson

import androidx.compose.foundation.layout.RowScope
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.ui.components.Button
import com.zoonk.schools.R
import com.zoonk.schools.api.models.TakeCertificateOutput
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.student.certificates.DrawnCertificate
import com.zoonk.schools.student.study.EndPage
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
    EndPage(
        title = stringResource(R.string.school_certificate_ready),
        navigator = navigator,
        onClose = onClose,
        header = header,
        actions = { main ->
            done()
            Button(onClick = onOpen, modifier = main) { Text(stringResource(R.string.school_certificate_open)) }
        },
    ) {
        DrawnCertificate(certificate.name, certificate.title, certificate.completedOn.toJavaLocalDate())
    }
}
