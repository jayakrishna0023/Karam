package app.jaetha;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.media.AudioAttributes;
import android.net.Uri;

import com.google.androidbrowserhelper.trusted.DelegationService;

/** Shows the site's notifications as the app's own. Android takes sound and vibration from the channel, not the web page, so each kind gets its own channel. */
public class Notifications extends DelegationService {
  @Override
  public boolean onNotifyNotificationWithChannel(String tag, int id, Notification n, String channelName) {
    NotificationManager manager = getSystemService(NotificationManager.class);
    if (!manager.areNotificationsEnabled()) return false;
    for (String old : new String[] {"buzz", "messages", "general_channel_id", "buzz-1", "message-1", "cheer-1", "reminder-1"}) manager.deleteNotificationChannel(old); // from versions 1.0 to 1.3
    NotificationChannel channel;
    String category;
    if (tag != null && tag.matches(".*buzz\\d+$")) {
      channel = channel("buzz", "Buzzes", 0, 500, 250, 500, 250, 300, 200, 500, 250, 500, 250, 300, 200, 500, 250, 500, 250, 300, 200, 500, 250, 900);
      category = Notification.CATEGORY_CALL;
    } else if (tag != null && tag.endsWith("note")) {
      channel = channel("message", "Messages", 0, 80, 50, 80, 50, 120, 80, 260);
      category = Notification.CATEGORY_MESSAGE;
    } else if (tag != null && tag.endsWith("partner")) {
      channel = channel("cheer", "Your partner's progress", 0, 50, 60, 50, 60, 50, 60, 50, 60, 50, 60, 300);
      category = Notification.CATEGORY_SOCIAL;
    } else {
      channel = channel("reminder", "Reminders", 0, 300, 300, 300);
      category = Notification.CATEGORY_REMINDER;
    }
    manager.createNotificationChannel(channel); // does nothing if it already exists, so choices made in Android's settings are kept
    manager.notify(tag, id, Notification.Builder.recoverBuilder(this, n).setChannelId(channel.getId()).setCategory(category).build());
    return manager.getNotificationChannel(channel.getId()).getImportance() != NotificationManager.IMPORTANCE_NONE;
  }

  // Android never changes the sound of a channel that exists: to change a sound, change the id's number too.
  private NotificationChannel channel(String sound, String name, long... vibration) {
    NotificationChannel c = new NotificationChannel(sound + "-2", name, NotificationManager.IMPORTANCE_HIGH);
    c.setVibrationPattern(vibration);
    c.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
    c.setSound(Uri.parse("android.resource://" + getPackageName() + "/raw/" + sound), new AudioAttributes.Builder()
        .setUsage(sound.equals("buzz") ? AudioAttributes.USAGE_NOTIFICATION_RINGTONE : AudioAttributes.USAGE_NOTIFICATION)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
    return c;
  }
}
