package app.jaetha;

import android.Manifest;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** On opening: asks to ring and to keep running, then opens the page. The browser reads the answer as it opens the app, and can stay wrong until it restarts if the answer changes later. */
public class Launch extends LauncherActivity {
  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    if (isFinishing()) return;
    if (shouldLaunchImmediately()) Listener.start(this);
    else if (state == null) ask(); // otherwise a question is still on screen, and its answer comes here
  }

  @Override
  protected boolean shouldLaunchImmediately() { return canRing() && !askBattery(); }

  private boolean canRing() { return Alerts.manager(this).areNotificationsEnabled(); }

  private boolean askBattery() { return Site.prefs(this).getInt("battery", 0) < 3 && !getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName()); }

  private void ask() {
    if (canRing()) battery();
    else if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 1);
    else explain();
  }

  @Override
  public void onRequestPermissionsResult(int code, String[] permissions, int[] results) { if (canRing()) battery(); else explain(); }

  // Android shows its own box only twice. After that, this one leads to the switch.
  private void explain() {
    if (isFinishing()) return;
    new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Light_Dialog_Alert).setTitle("Let Jaetha ring").setMessage("Notifications are off, so you won't hear buzzes or messages. Turn them on in the next screen.")
        .setPositiveButton("Turn on", (d, w) -> startActivityForResult(Settings.notifications(this), 2)).setNegativeButton("Not now", (d, w) -> battery()).setOnCancelListener((d) -> battery()).show();
  }

  private void battery() {
    if (!canRing() || !askBattery()) { go(); return; }
    Site.prefs(this).edit().putInt("battery", Site.prefs(this).getInt("battery", 0) + 1).apply();
    try { startActivityForResult(Settings.battery(this), 3); } catch (RuntimeException e) { go(); } // some phones leave this screen out
  }

  @Override
  protected void onActivityResult(int code, int result, Intent data) { if (code == 2) battery(); else if (code == 3) go(); else super.onActivityResult(code, result, data); }

  private void go() {
    if (isFinishing()) return;
    Listener.start(this);
    launchTwa();
  }

  // Hands the page this phone's key. Always our own site, whatever address the app was opened with: only the section is taken from it.
  @Override
  protected Uri getLaunchingUrl() {
    Uri asked = getIntent().getData();
    String tab = asked == null || asked.getFragment() == null ? "today" : asked.getFragment();
    return Uri.parse(getString(R.string.site) + "/").buildUpon().encodedFragment((tab.matches("[a-z]{2,10}") ? tab : "today") + "&phone=" + Site.key(this)).build();
  }
}
