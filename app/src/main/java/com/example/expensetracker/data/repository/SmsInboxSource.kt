package com.example.expensetracker.data.repository

import android.content.ContentResolver
import android.provider.BaseColumns
import android.provider.Telephony
import com.example.expensetracker.data.model.ExpenseTransaction
import com.example.expensetracker.data.parser.SmsExpenseParser

class SmsInboxSource(private val contentResolver: ContentResolver) {
    fun readExpenses(): List<ExpenseTransaction> {
        val projection = arrayOf(
            BaseColumns._ID,
            Telephony.Sms.BODY,
            Telephony.Sms.DATE,
        )

        return contentResolver.query(
            Telephony.Sms.Inbox.CONTENT_URI,
            projection,
            null,
            null,
            "${Telephony.Sms.DATE} DESC",
        )?.use { cursor ->
            val bodyColumn = cursor.getColumnIndexOrThrow(Telephony.Sms.BODY)
            val dateColumn = cursor.getColumnIndexOrThrow(Telephony.Sms.DATE)
            val expenses = mutableListOf<ExpenseTransaction>()

            while (cursor.moveToNext()) {
                val body = cursor.getString(bodyColumn)
                if (body.isNullOrBlank()) continue

                val timestampMillis = cursor.getLong(dateColumn)
                SmsExpenseParser.parse(body, timestampMillis)?.let { expenses += it }
            }

            expenses
        } ?: emptyList()
    }
}
