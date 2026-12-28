package uk.co.catechesis;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.widget.RemoteViews;

/** The learner's window at any size; the layout scales the picture. A tap opens the app where it was left. */
public class WindowWidget extends AppWidgetProvider {
    static void redraw(Context context) {
        AppWidgetManager.getInstance(context)
            .updateAppWidget(new ComponentName(context, WindowWidget.class), views(context));
    }

    static RemoteViews views(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.window_widget);
        Bitmap window = WidgetData.window(context);
        if (window != null) views.setImageViewBitmap(R.id.window, window);
        String tally = WidgetData.tally(context);
        if (tally != null) views.setContentDescription(R.id.window, context.getString(R.string.window_tally, tally));
        // The same intent as the app's icon, so a session in progress is returned to, not restarted.
        Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (open != null) views.setOnClickPendingIntent(R.id.window, PendingIntent.getActivity(context, 1, open, PendingIntent.FLAG_IMMUTABLE));
        return views;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        redraw(context);
    }
}
