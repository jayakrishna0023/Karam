package app.jaetha;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;

import com.google.androidbrowserhelper.trusted.DelegationService;

/** Shows the site's notifications as the app's own. Android takes the vibration from the channel, not the web page, so buzzes get a channel of their own. */
public class Notifications extends DelegationService {
  private static final long[] PATTERN = {0, 600, 150, 600, 150, 600, 150, 900};

  @Override
  public boolean onNotifyNotificationWithChannel(String tag, int id, Notification n, String channelName) {
    if (tag == null || !tag.contains("buzz")) return super.onNotifyNotificationWithChannel(tag, id, n, channelName);
    NotificationManager manager = getSystemService(NotificationManager.class);
    if (!manager.areNotificationsEnabled()) return false;
    NotificationChannel channel = new NotificationChannel("buzz", "Buzzes", NotificationManager.IMPORTANCE_HIGH);
    channel.setDescription("Your partner pressed the buzz button");
    channel.setVibrationPattern(PATTERN);
    channel.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
        new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build());
    channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
    manager.createNotificationChannel(channel); // does nothing if it already exists, so choices made in Android's settings are kept
    manager.notify(tag, id, Notification.Builder.recoverBuilder(this, n).setChannelId("buzz").setCategory(Notification.CATEGORY_CALL).build());
    return manager.getNotificationChannel("buzz").getImportance() != NotificationManager.IMPORTANCE_NONE;
  }
}
