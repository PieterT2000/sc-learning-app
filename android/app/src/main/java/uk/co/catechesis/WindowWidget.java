package uk.co.catechesis;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.graphics.Bitmap;
import android.widget.RemoteViews;

/** The learner's window at any size; the layout scales the picture. A tap opens the window's page. */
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
        views.setOnClickPendingIntent(R.id.window, LaunchActivity.open(context, LaunchActivity.WINDOW));
        return views;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        redraw(context);
    }
}
