package com.localexpensetracker.notifications

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Telephony
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class ExpenseSmsReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
    val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
    if (messages.isEmpty()) return
    val body = combineMessageBodies(messages.map { it.messageBody.orEmpty() })
    val timestamp = messages.minOfOrNull { it.timestampMillis } ?: System.currentTimeMillis()
    val expense = NativeExpenseClassifier.parse(body) ?: return
    val preferences = NotificationPreferences(context)
    val duplicateKey = deliveryKey(timestamp, body)
    if (preferences.isDuplicate(duplicateKey)) return

    val month = SimpleDateFormat("yyyy-MM", Locale.ROOT).format(Date(timestamp))
    if (preferences.monthKey != month) {
      preferences.monthKey = month
      preferences.monthSpent = 0.0
    }
    if (NativeExpenseClassifier.countsTowardBudget(expense.title)) {
      preferences.rollDayIfNeeded(timestamp)
      preferences.monthSpent += expense.amount.toDouble()
      preferences.daySpent += expense.amount.toDouble()
      if (preferences.weeklyEnabled) {
        preferences.weekSpent += expense.amount.toDouble()
      }
    }

    if (!canNotify(context)) return
    val notifications = LedgerNotificationManager(context)
    if (preferences.realTimeEnabled) {
      notifications.showExpense(expense, duplicateKey.hashCode())
    }
    if (preferences.budgetEnabled && preferences.budgetAmount > 0.0) {
      val reached =
        BudgetThresholds.reached(
          spent = preferences.monthSpent,
          budget = preferences.budgetAmount,
          enabled80 = preferences.budget80Enabled,
          enabled100 = preferences.budget100Enabled,
          wasSent = { threshold ->
            preferences.wasBudgetThresholdSent(month, threshold)
          },
        )
      for (threshold in reached) {
        preferences.markBudgetThresholdSent(month, threshold)
        notifications.showBudget(
          threshold,
          preferences.monthSpent,
          "$month:$threshold".hashCode(),
        )
      }
    }
  }

  private fun canNotify(context: Context): Boolean {
    if (
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
        ContextCompat.checkSelfPermission(
          context,
          Manifest.permission.POST_NOTIFICATIONS,
        ) != PackageManager.PERMISSION_GRANTED
    ) {
      return false
    }
    return NotificationManagerCompat.from(context).areNotificationsEnabled()
  }

  companion object {
    internal fun combineMessageBodies(parts: List<String>): String =
      parts.joinToString(separator = "")

    internal fun deliveryKey(timestamp: Long, body: String): String =
      "$timestamp:${body.hashCode()}"
  }
}
