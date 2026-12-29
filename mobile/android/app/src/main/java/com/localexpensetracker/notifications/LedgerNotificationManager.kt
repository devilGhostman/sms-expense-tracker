package com.localexpensetracker.notifications

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.localexpensetracker.MainActivity
import com.localexpensetracker.R
import java.text.NumberFormat
import java.util.Currency
import java.util.Locale

class LedgerNotificationManager(private val context: Context) {
  fun createChannels() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(NotificationManager::class.java)
    manager.createNotificationChannels(
      listOf(
        NotificationChannel(
          EXPENSE_CHANNEL,
          "Real-time expenses",
          NotificationManager.IMPORTANCE_DEFAULT,
        ).apply {
          description = "Private alerts for expenses detected from bank SMS"
          lockscreenVisibility = android.app.Notification.VISIBILITY_PRIVATE
        },
        NotificationChannel(
          BUDGET_CHANNEL,
          "Budget alerts",
          NotificationManager.IMPORTANCE_DEFAULT,
        ),
        NotificationChannel(
          SUMMARY_CHANNEL,
          "Spending summaries",
          NotificationManager.IMPORTANCE_DEFAULT,
        ),
      ),
    )
  }

  fun showExpense(expense: ClassifiedExpense, notificationId: Int) {
    notify(
      notificationId,
      EXPENSE_CHANNEL,
      "Expense detected",
      "${formatCurrency(expense.amount.toDouble())} · ${expense.title}",
    )
  }

  fun showBudget(percent: Int, spent: Double, notificationId: Int) {
    notify(
      notificationId,
      BUDGET_CHANNEL,
      "Monthly budget $percent%",
      "${formatCurrency(spent)} spent this month",
    )
  }

  fun showWeekly(spent: Double) {
    notify(
      WEEKLY_NOTIFICATION_ID,
      SUMMARY_CHANNEL,
      "Your weekly spending",
      "${formatCurrency(spent)} spent this week",
    )
  }

  fun showDaily(spent: Double) {
    notify(
      DAILY_NOTIFICATION_ID,
      SUMMARY_CHANNEL,
      "Yesterday's spending",
      "${formatCurrency(spent)} spent yesterday",
    )
  }

  private fun notify(id: Int, channel: String, title: String, text: String) {
    createChannels()
    val launchIntent =
      Intent(context, MainActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
      }
    val pendingIntent =
      PendingIntent.getActivity(
        context,
        0,
        launchIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    val notification =
      NotificationCompat.Builder(context, channel)
        .setSmallIcon(R.drawable.ic_notification_ledger)
        .setContentTitle(title)
        .setContentText(text)
        .setContentIntent(pendingIntent)
        .setAutoCancel(true)
        .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
        .setCategory(NotificationCompat.CATEGORY_STATUS)
        .build()
    NotificationManagerCompat.from(context).notify(id, notification)
  }

  private fun formatCurrency(amount: Double): String =
    NumberFormat.getCurrencyInstance(Locale.forLanguageTag("en-IN")).apply {
      currency = Currency.getInstance("INR")
      maximumFractionDigits = if (amount % 1.0 == 0.0) 0 else 2
    }.format(amount)

  companion object {
    const val EXPENSE_CHANNEL = "ledger_expenses"
    const val BUDGET_CHANNEL = "ledger_budget"
    const val SUMMARY_CHANNEL = "ledger_summaries"
    private const val WEEKLY_NOTIFICATION_ID = 7_001
    private const val DAILY_NOTIFICATION_ID = 7_002
  }
}
