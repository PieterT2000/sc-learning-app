package uk.co.catechesis;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsCallback;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsService;
import androidx.browser.customtabs.CustomTabsServiceConnection;
import androidx.browser.customtabs.CustomTabsSession;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;
import java.util.List;

/**
 * Opens the site full screen in Chrome (a Trusted Web Activity), which shares its saved progress with the site
 * opened in Chrome itself. This activity stays underneath, to receive what the page sends for the widgets
 * (lib/androidWidgets.ts), and closes when the site is left.
 */
public class LaunchActivity extends Activity {
    /** The intent actions that start a session at once and open the window's page; any other opens Home. */
    static final String JUMP_IN = "uk.co.catechesis.JUMP_IN";
    static final String WINDOW = "uk.co.catechesis.WINDOW";

    private Uri site;
    private CustomTabsSession session;
    private boolean bound, launched, trusted, loaded;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        // Made again after Android closed the app to free memory: the site has already been shown and left.
        if (saved != null) {
            finish();
            return;
        }
        site = Uri.parse(getString(R.string.site));
        // Chrome first, as that is where the progress of anyone who installed the site is likely to be.
        String browser = CustomTabsClient.getPackageName(this, List.of("com.android.chrome"), true);
        if (browser == null) browser = CustomTabsClient.getPackageName(this, null);
        if (browser != null) bound = CustomTabsClient.bindCustomTabsService(this, browser, connection);
        if (!bound) openInBrowser();
    }

    @Override
    protected void onRestart() {
        super.onRestart();
        if (launched) finish();
    }

    @Override
    protected void onDestroy() {
        if (bound) unbindService(connection);
        super.onDestroy();
    }

    /**
     * For a widget: opens the app at one of the actions above. CLEAR_TOP closes the site if it is already open, so it
     * opens again at the new page, not on top of the old one.
     */
    static PendingIntent open(Context context, String action) {
        Intent intent = new Intent(context, LaunchActivity.class)
            .setAction(action)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE);
    }

    private Uri page() {
        String action = getIntent().getAction();
        return Uri.parse(site + (JUMP_IN.equals(action) ? "/?start=jump-in" : WINDOW.equals(action) ? "/#window" : "/"));
    }

    /** With no browser that can show the site full screen, it opens as an ordinary page and the widgets don't update. */
    private void openInBrowser() {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, page()));
        } catch (ActivityNotFoundException e) {
            android.widget.Toast.makeText(this, R.string.no_browser, android.widget.Toast.LENGTH_LONG).show();
        }
        finish();
    }

    private final CustomTabsServiceConnection connection = new CustomTabsServiceConnection() {
        @Override
        public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
            if (launched || isFinishing()) return; // the browser restarted
            client.warmup(0); // needed before validateRelationship
            session = client.newSession(callback);
            if (session == null) {
                openInBrowser();
                return;
            }
            session.validateRelationship(CustomTabsService.RELATION_USE_AS_ORIGIN, site, null);
            int colour = getColor(R.color.page);
            new TrustedWebActivityIntentBuilder(page())
                .setDefaultColorSchemeParams(new CustomTabColorSchemeParams.Builder()
                    .setToolbarColor(colour)
                    .setNavigationBarColor(colour)
                    .build())
                .build(session)
                .launchTrustedWebActivity(LaunchActivity.this);
            launched = true;
        }

        @Override
        public void onServiceDisconnected(ComponentName name) {}
    };

    /** Asks for the message channel once the browser has checked the app belongs to the site and the page has loaded. */
    private void openChannel() {
        if (trusted && loaded) session.requestPostMessageChannel(site, site, new Bundle());
    }

    // Called on the main thread.
    private final CustomTabsCallback callback = new CustomTabsCallback() {
        @Override
        public void onRelationshipValidationResult(int relation, Uri origin, boolean result, Bundle extras) {
            trusted = result;
            openChannel();
        }

        @Override
        public void onNavigationEvent(int event, Bundle extras) {
            if (event != NAVIGATION_FINISHED) return;
            loaded = true;
            openChannel();
        }

        @Override
        public void onMessageChannelReady(Bundle extras) {
            // The page is given its end of the channel with the first message, whatever that says.
            session.postMessage("widgets", null);
        }

        @Override
        public void onPostMessage(String message, Bundle extras) {
            WidgetData.save(LaunchActivity.this, message);
        }
    };
}
