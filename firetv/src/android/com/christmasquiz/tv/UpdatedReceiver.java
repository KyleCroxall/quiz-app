package com.christmasquiz.tv;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Reopens the quiz after it has updated itself. */
public final class UpdatedReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (!Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) return;
        try {
            Intent open = new Intent(context, MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(open);
        } catch (Exception ignored) {
            // Some versions of Android don't allow this; the quiz is then reopened from the home screen.
        }
    }
}
