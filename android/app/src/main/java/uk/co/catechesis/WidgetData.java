package uk.co.catechesis;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import android.util.Log;
import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.Arrays;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** What the widgets show, as the page last sent it (updateAndroidWidgets in lib/androidWidgets.ts). */
final class WidgetData {
    private WidgetData() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("widgets", Context.MODE_PRIVATE);
    }

    private static File picture(Context context) {
        return new File(context.getFilesDir(), "window.webp");
    }

    /** Keeps a message from the page and redraws the widgets. One that can't be read changes nothing. */
    static void save(Context context, String message) {
        boolean newPicture = false;
        try {
            JSONObject data = new JSONObject(message);
            String jump = data.getJSONArray("jump").toString();
            String tally = data.getString("tally");
            if (!data.isNull("window")) {
                String url = data.getString("window");
                byte[] image = Base64.decode(url.substring(url.indexOf(',') + 1), Base64.DEFAULT);
                if (BitmapFactory.decodeByteArray(image, 0, image.length) == null) throw new IOException("Not a picture");
                newPicture = !picture(context).exists() || !Arrays.equals(image, Files.readAllBytes(picture(context).toPath()));
                // Written beside the old one and then swapped, so a widget never reads half a picture.
                File part = new File(context.getFilesDir(), "window.part");
                Files.write(part.toPath(), image);
                Files.move(part.toPath(), picture(context).toPath(), StandardCopyOption.REPLACE_EXISTING);
            }
            prefs(context).edit().putString("jump", jump).putString("tally", tally).apply();
        } catch (JSONException | IOException | IllegalArgumentException e) {
            Log.w("Catechesis", "Could not read the page's message", e);
            return;
        }
        JumpInWidget.redraw(context);
        WindowWidget.redraw(context);
        // Android limits how often an icon may change while another app is in front, so only when it looks different.
        if (newPicture) LiveIconActivity.redraw(context);
    }

    /** What Jump in recommends at this time ("range" and "reason"), or null before the site has first been opened. */
    static JSONObject jumpIn(Context context, long now) {
        JSONObject current = null;
        try {
            JSONArray entries = new JSONArray(prefs(context).getString("jump", "[]"));
            for (int i = 0; i < entries.length(); i++) {
                JSONObject entry = entries.getJSONObject(i);
                if (current == null || entry.getLong("from") <= now) current = entry;
            }
        } catch (JSONException e) {
            Log.w("Catechesis", "Could not read the saved recommendation", e);
        }
        return current;
    }

    /** "41 of 107 answered, 12 gold", or null before the site has first been opened. */
    static String tally(Context context) {
        return prefs(context).getString("tally", null);
    }

    /** The window, or null before the site has first been opened. */
    static Bitmap window(Context context) {
        File picture = picture(context);
        return picture.exists() ? BitmapFactory.decodeFile(picture.getPath()) : null;
    }
}
