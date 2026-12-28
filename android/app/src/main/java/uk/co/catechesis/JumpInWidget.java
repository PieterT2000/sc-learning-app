package uk.co.catechesis;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** Home's Jump in button on the home screen: says what it will start and why, and starts it. */
public class JumpInWidget extends AppWidgetProvider {
    static void redraw(Context context) {
        AppWidgetManager.getInstance(context)
            .updateAppWidget(new ComponentName(context, JumpInWidget.class), views(context, System.currentTimeMillis()));
    }

    static RemoteViews views(Context context, long now) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.jump_in_widget);
        JSONObject jump = WidgetData.jumpIn(context, now);
        if (jump != null) {
            views.setTextViewText(R.id.range, context.getString(R.string.jump_in_range, jump.optString("range")));
            views.setTextViewText(R.id.reason, jump.optString("reason"));
        }
        // CLEAR_TOP closes the site if it is already open, so it opens again at the new session, not on top of the old one.
        Intent open = new Intent(context, LaunchActivity.class)
            .setAction(LaunchActivity.JUMP_IN)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        views.setOnClickPendingIntent(R.id.jump_in, PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE));
        return views;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        redraw(context);
    }
}
