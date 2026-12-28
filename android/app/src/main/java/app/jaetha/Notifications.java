package app.jaetha;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;

import com.google.androidbrowserhelper.trusted.DelegationService;

/** Shows the site's notifications as the app's own. Android takes the vibration from the channel, not the web page, so buzzes and messages each get a channel. */
public class Notifications extends DelegationService {
  @Override
  public boolean onNotifyNotificationWithChannel(String tag, int id, Notification n, String channelName) {
    boolean buzz = tag != null && tag.matches(".*buzz\\d+$"), message = tag != null && tag.endsWith("note");
    if (!buzz && !message) return super.onNotifyNotificationWithChannel(tag, id, n, channelName);
    NotificationManager manager = getSystemService(NotificationManager.class);
    if (!manager.areNotificationsEnabled()) return false;
    NotificationChannel channel = new NotificationChannel(buzz ? "buzz" : "messages", buzz ? "Buzzes" : "Messages", NotificationManager.IMPORTANCE_HIGH);
    channel.setVibrationPattern(buzz ? new long[] {0, 600, 150, 600, 150, 600, 150, 900} : new long[] {0, 120, 80, 120, 80, 250});
    if (buzz) channel.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
        new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build());
    manager.createNotificationChannel(channel); // does nothing if it already exists, so choices made in Android's settings are kept
    manager.notify(tag, id, Notification.Builder.recoverBuilder(this, n).setChannelId(channel.getId())
        .setCategory(buzz ? Notification.CATEGORY_CALL : Notification.CATEGORY_MESSAGE).build());
    return manager.getNotificationChannel(channel.getId()).getImportance() != NotificationManager.IMPORTANCE_NONE;
  }
}
