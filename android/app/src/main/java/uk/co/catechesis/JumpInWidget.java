package uk.co.catechesis;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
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
        views.setOnClickPendingIntent(R.id.jump_in, LaunchActivity.open(context, LaunchActivity.JUMP_IN));
        return views;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        redraw(context);
    }
}
