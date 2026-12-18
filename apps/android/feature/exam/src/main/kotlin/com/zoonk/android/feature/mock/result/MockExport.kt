package com.zoonk.android.feature.mock.result

import android.content.ClipData
import android.content.Context
import android.content.Intent
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.R
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.certificates.CertificateFiles
import com.zoonk.android.feature.mock.runner.MockRunStore
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.OutlinedButton
import kotlinx.coroutines.launch
import java.io.File

/** Main's `MockResultExport`: the finished mock as one file the learner can hand to their own AI tools. */
class MockExportViewModel(
    private val store: MockRunStore,
    private val blockId: String,
) : ViewModel() {
    val visit = Visit { exporting = false }
    val exported = visit.outcome<File>()
    val failed = visit.outcome<Unit>()

    var exporting by mutableStateOf(false)
        private set

    fun export() {
        if (exporting) return
        failed.clear()
        exporting = true
        val started = visit.number
        viewModelScope.launch {
            try {
                when (val result = store.export(blockId)) {
                    is MutationResult.Done -> exported.send(started, result.value)
                    is MutationResult.Failed -> failed.send(started, Unit)
                    MutationResult.Obsolete -> Unit
                }
            } finally {
                if (visit.number == started) exporting = false
            }
        }
    }
}

@Composable
internal fun ExportButton(viewModel: MockExportViewModel) {
    val context = LocalContext.current
    VisitOf(viewModel.visit)
    ActOn(viewModel.exported) { context.shareFile(it) }
    if (viewModel.failed.value != null) {
        InlineFailure(stringResource(R.string.settings_download_failed), Modifier.padding(bottom = 12.dp))
    }
    OutlinedButton(
        onClick = viewModel::export,
        modifier = Modifier.fillMaxWidth(),
        busy = viewModel.exporting,
        leadingIcon = { ButtonIcon(R.drawable.ic_share) },
        size = ButtonSize.Large,
    ) { Text(stringResource(R.string.mock_result_export)) }
}

private fun Context.shareFile(file: File) {
    val uri = FileProvider.getUriForFile(this, packageName + CertificateFiles.AUTHORITY_SUFFIX, file)
    val send =
        Intent(Intent.ACTION_SEND).apply {
            // Plain text reaches every app that takes text; the file is Markdown, which reads as it is.
            type = "text/plain"
            putExtra(Intent.EXTRA_STREAM, uri)
            clipData = ClipData.newRawUri(file.name, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
    startActivity(Intent.createChooser(send, null))
}
