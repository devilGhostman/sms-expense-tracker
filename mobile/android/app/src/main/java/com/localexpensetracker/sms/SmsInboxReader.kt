package com.localexpensetracker.sms

import android.content.ContentResolver
import android.provider.BaseColumns
import android.provider.Telephony

data class SmsInboxMessage(
  val id: String,
  val body: String,
  val date: Long,
)

class SmsInboxReader(private val contentResolver: ContentResolver) {
  fun read(maxCount: Int, minDateMillis: Long): List<SmsInboxMessage> {
    val projection =
      arrayOf(
        BaseColumns._ID,
        Telephony.Sms.BODY,
        Telephony.Sms.DATE,
      )
    val selection = if (minDateMillis > 0L) "${Telephony.Sms.DATE} >= ?" else null
    val selectionArgs = if (minDateMillis > 0L) arrayOf(minDateMillis.toString()) else null

    return contentResolver
      .query(
        Telephony.Sms.Inbox.CONTENT_URI,
        projection,
        selection,
        selectionArgs,
        "${Telephony.Sms.DATE} DESC",
      )
      ?.use { cursor ->
        val idColumn = cursor.getColumnIndexOrThrow(BaseColumns._ID)
        val bodyColumn = cursor.getColumnIndexOrThrow(Telephony.Sms.BODY)
        val dateColumn = cursor.getColumnIndexOrThrow(Telephony.Sms.DATE)
        val messages = mutableListOf<SmsInboxMessage>()

        while (cursor.moveToNext() && messages.size < maxCount) {
          val body = cursor.getString(bodyColumn)
          if (body.isNullOrBlank()) continue
          messages +=
            SmsInboxMessage(
              id = cursor.getLong(idColumn).toString(),
              body = body,
              date = cursor.getLong(dateColumn),
            )
        }
        messages
      } ?: emptyList()
  }
}
