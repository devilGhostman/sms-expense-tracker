package com.localexpensetracker.notifications

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class DailySummaryReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val preferences = NotificationPreferences(context)
    if (!preferences.dailyEnabled) return
    preferences.rollDayIfNeeded()
    LedgerNotificationManager(context).showDaily(preferences.previousDaySpent)
  }
}
