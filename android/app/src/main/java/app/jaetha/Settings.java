package app.jaetha;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/** Opens this app's page in the phone's notification settings, from a button on the site. */
public class Settings extends Activity {
  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName()));
    finish();
  }
}
