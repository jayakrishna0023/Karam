package app.jaetha;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** Asks for notifications before the page opens. The browser reads the answer as it opens the app, and can stay wrong until it restarts if the answer changes later. */
public class Launch extends LauncherActivity {
  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    if (!isFinishing() && !shouldLaunchImmediately()) requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 1);
  }

  @Override
  protected boolean shouldLaunchImmediately() {
    return Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
  }

  @Override
  public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
    if (!isFinishing()) launchTwa(); // opens either way; Android stops asking after two refusals
  }
}
