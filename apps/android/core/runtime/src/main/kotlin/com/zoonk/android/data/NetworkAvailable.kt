package com.zoonk.android.data

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.map

/** Each time the device's default network becomes usable, the first time included, while collected. */
fun networkAvailable(context: Context): Flow<Unit> = connectionState(context).filter { it }.map { }

fun connectionState(context: Context): Flow<Boolean> {
    val manager = context.getSystemService(ConnectivityManager::class.java) ?: return emptyFlow()
    return callbackFlow {
        val callback =
            object : ConnectivityManager.NetworkCallback() {
                override fun onCapabilitiesChanged(
                    network: Network,
                    capabilities: NetworkCapabilities,
                ) {
                    trySend(capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED))
                }

                override fun onLost(network: Network) {
                    trySend(false)
                }
            }
        manager.registerDefaultNetworkCallback(callback)
        if (manager.activeNetwork == null) trySend(false)
        awaitClose { manager.unregisterNetworkCallback(callback) }
    }.distinctUntilChanged()
}
