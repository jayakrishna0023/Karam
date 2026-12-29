package app.jaetha;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.PowerManager;

import static android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS;
import static android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS;
import static android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS;
import static android.provider.Settings.EXTRA_APP_PACKAGE;

/** Opens this app's pages in the phone's settings, from buttons on the site. */
public class Settings extends Activity {
  static Intent notifications(Context c) { return new Intent(ACTION_APP_NOTIFICATION_SETTINGS).putExtra(EXTRA_APP_PACKAGE, c.getPackageName()); }
  static Intent details(Context c) { return new Intent(ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", c.getPackageName(), null)); }
  @SuppressLint("BatteryLife") static Intent battery(Context c) { return new Intent(ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.fromParts("package", c.getPackageName(), null)); }

  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    if (state != null) return; // already showing one
    String page = getIntent().getData() == null ? "" : String.valueOf(getIntent().getData().getHost());
    boolean free = getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName());
    try { startActivityForResult(page.equals("notifications") ? notifications(this) : page.equals("battery") && !free ? battery(this) : details(this), 1); }
    catch (RuntimeException e) { startActivityForResult(details(this), 1); }
  }

  @Override
  protected void onActivityResult(int code, int result, Intent data) { Listener.start(this); finish(); } // tells the page what changed
}
