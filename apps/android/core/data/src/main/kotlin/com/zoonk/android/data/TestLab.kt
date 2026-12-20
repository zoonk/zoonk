package com.zoonk.android.data

import android.content.Context
import android.provider.Settings

/**
 * Firebase Test Lab sets this on its devices, which run Google Play's pre-launch reports. A store's
 * human reviewer uses a phone of their own, which never has it.
 */
fun Context.isTestLabDevice(): Boolean = Settings.System.getString(contentResolver, "firebase.test.lab") == "true"

/** Tells the API a Test Lab robot sent the request, so its goals copy a plan already built and its account stays out of stats. */
internal const val AUTOMATED_TEST_HEADER = "Zoonk-Automated-Test"

internal const val AUTOMATED_TEST_HEADER_VALUE = "firebase-test-lab"
