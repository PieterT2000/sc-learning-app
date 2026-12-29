package uk.co.catechesis;

import android.app.Activity;
import android.content.Context;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.drawable.Icon;
import android.os.Bundle;
import java.util.List;

/**
 * An icon for the home screen that shows the learner's window. Android fixes an app's own icon when it is installed,
 * but lets a shortcut's picture change, so this is a shortcut that opens the app just as its icon does. Android runs
 * this, unseen, when the shortcut is picked from the list of widgets.
 */
public class LiveIconActivity extends Activity {
    private static final String ID = "window-icon";
    /** The size Android asks for, in pixels, and how much of it the window fills: launchers crop the outer edge. */
    private static final int SIZE = 432;
    private static final float WINDOW = 0.62f;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        setResult(RESULT_OK, getSystemService(ShortcutManager.class).createShortcutResultIntent(shortcut(this)));
        finish();
    }

    /** Shows the latest window on the icon, if it is on the home screen. */
    static void redraw(Context context) {
        ShortcutManager shortcuts = context.getSystemService(ShortcutManager.class);
        for (ShortcutInfo pinned : shortcuts.getPinnedShortcuts()) {
            if (pinned.getId().equals(ID)) shortcuts.updateShortcuts(List.of(shortcut(context)));
        }
    }

    static ShortcutInfo shortcut(Context context) {
        return new ShortcutInfo.Builder(context, ID)
            .setShortLabel(context.getString(R.string.app_name))
            .setIcon(Icon.createWithAdaptiveBitmap(picture(context)))
            .setIntent(context.getPackageManager().getLaunchIntentForPackage(context.getPackageName()))
            .build();
    }

    static Bitmap picture(Context context) {
        Bitmap window = WidgetData.window(context);
        if (window == null) window = BitmapFactory.decodeResource(context.getResources(), R.drawable.window_empty);
        Bitmap icon = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(icon);
        canvas.drawColor(context.getColor(R.color.page));
        float edge = SIZE * (1 - WINDOW) / 2;
        canvas.drawBitmap(window, null, new RectF(edge, edge, SIZE - edge, SIZE - edge), new Paint(Paint.FILTER_BITMAP_FLAG));
        return icon;
    }
}
