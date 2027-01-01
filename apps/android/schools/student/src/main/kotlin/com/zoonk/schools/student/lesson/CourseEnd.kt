package com.zoonk.schools.student.lesson

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.Button
import com.zoonk.schools.R
import com.zoonk.schools.api.models.TakeCertificateOutput
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.student.certificates.DrawnCertificate
import com.zoonk.schools.student.study.EndPage
import kotlinx.datetime.toJavaLocalDate
import com.zoonk.android.R as ZoonkR

private val MARK_SIZE = 28.dp

/** What a button at a lesson's end says: a mark alone to a child who doesn't read yet. */
@Composable
internal fun EndLabel(
    label: String,
    @DrawableRes mark: Int,
    heard: Boolean,
) {
    if (heard) {
        Icon(painterResource(mark), contentDescription = label, modifier = Modifier.size(MARK_SIZE))
    } else {
        Text(label)
    }
}

/** The last lesson of a course: the certificate itself is what it says. */
@Composable
internal fun CourseEnd(
    certificate: TakeCertificateOutput,
    navigator: SchoolNavigator,
    onClose: () -> Unit,
    header: @Composable RowScope.() -> Unit,
    done: @Composable () -> Unit,
    heard: Boolean,
    goal: @Composable () -> Unit,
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
                EndLabel(stringResource(R.string.school_certificate_open), ZoonkR.drawable.ic_workspace_premium, heard)
            }
        },
    ) {
        goal()
        DrawnCertificate(certificate.name, certificate.title, certificate.completedOn.toJavaLocalDate())
    }
}
