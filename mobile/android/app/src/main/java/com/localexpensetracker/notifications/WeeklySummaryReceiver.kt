package com.localexpensetracker.notifications

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class WeeklySummaryReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val preferences = NotificationPreferences(context)
    if (!preferences.weeklyEnabled) return
    LedgerNotificationManager(context).showWeekly(preferences.weekSpent)
    preferences.weekSpent = 0.0
  }
}
