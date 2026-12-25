package com.zoonk.android.app

import android.content.Context
import android.net.Uri
import androidx.core.content.FileProvider
import java.io.File

/** A file of the app's cache as another app may open it, through the file provider each app's manifest declares. */
fun sharedFile(
    context: Context,
    file: File,
): Uri = FileProvider.getUriForFile(context, "${context.packageName}.files", file)
