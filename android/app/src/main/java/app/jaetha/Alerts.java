package app.jaetha;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.service.notification.StatusBarNotification;

import org.json.JSONObject;

/** Shows the notifications. Android takes sound and vibration from the channel, so each kind has its own. */
final class Alerts {
  static NotificationManager manager(Context c) { return c.getSystemService(NotificationManager.class); }

  static String kindOf(String tag) {
    if (tag == null) return "reminder";
    return tag.matches(".*buzz\\d*$") ? "buzz" : tag.endsWith("note") ? "message" : tag.endsWith("partner") ? "cheer" : "reminder";
  }

  static String channel(Context c, String kind) {
    for (String old : new String[] {"buzz", "messages", "general_channel_id", "buzz-1", "message-1", "cheer-1", "reminder-1"}) manager(c).deleteNotificationChannel(old); // from versions 1.0 to 1.3
    switch (kind) {
      case "buzz": return channel(c, "buzz", "Buzzes", 0, 500, 250, 500, 250, 300, 200, 500, 250, 500, 250, 300, 200, 500, 250, 500, 250, 300, 200, 500, 250, 900);
      case "message": return channel(c, "message", "Messages", 0, 80, 50, 80, 50, 120, 80, 260);
      case "cheer": return channel(c, "cheer", "Your partner's progress", 0, 50, 60, 50, 60, 50, 60, 50, 60, 50, 60, 300);
      default: return channel(c, "reminder", "Reminders", 0, 300, 300, 300);
    }
  }

  // Android never changes the sound of a channel that exists: to change a sound, change the id's number too.
  private static String channel(Context c, String sound, String name, long... vibration) {
    NotificationChannel channel = new NotificationChannel(sound + "-2", name, NotificationManager.IMPORTANCE_HIGH);
    channel.setVibrationPattern(vibration);
    channel.setSound(Uri.parse("android.resource://" + c.getPackageName() + "/raw/" + sound), new AudioAttributes.Builder()
        .setUsage(sound.equals("buzz") ? AudioAttributes.USAGE_NOTIFICATION_RINGTONE : AudioAttributes.USAGE_NOTIFICATION)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
    manager(c).createNotificationChannel(channel); // does nothing if it already exists, so choices made in Android's settings are kept
    return channel.getId();
  }

  static boolean allowed(Context c, String kind) {
    return manager(c).areNotificationsEnabled() && manager(c).getNotificationChannel(channel(c, kind)).getImportance() != NotificationManager.IMPORTANCE_NONE;
  }

  /** True when the phone has shown it, now or before: the same alert can come by both routes. */
  static synchronized boolean show(Context c, JSONObject d) {
    String kind = d.optString("kind", "reminder"), tag = d.optString("tag", "test"), title = d.optString("title", "Jaetha"), body = d.optString("body"), n = "," + d.optLong("n") + ",";
    if (!allowed(c, kind)) return false;
    String shown = Site.prefs(c).getString("shown", ",");
    if (shown.contains(n)) return true;
    Notification.Builder b = new Notification.Builder(c, channel(c, kind));
    String lines = body;
    if (kind.equals("message")) {
      int count = 1;
      for (StatusBarNotification s : manager(c).getActiveNotifications()) if (tag.equals(s.getTag())) {
        String[] old = s.getNotification().extras.getString("lines", "").split("\n");
        count += s.getNotification().extras.getInt("count");
        StringBuilder all = new StringBuilder();
        for (int i = Math.max(0, old.length - 4); i < old.length; i++) all.append(old[i]).append('\n');
        lines = all + body.replace('\n', ' ');
      }
      b.getExtras().putString("lines", lines);
      b.getExtras().putInt("count", count);
      if (count > 1) title += " (" + count + " messages)";
      b.addAction(new Notification.Action.Builder(null, "Reply", action(c, "reply", tag)).addRemoteInput(new RemoteInput.Builder("text").setLabel("Your message").build()).setAllowGeneratedReplies(true).build());
    }
    if (kind.equals("buzz")) b.addAction(new Notification.Action.Builder(null, "Buzz back", action(c, "back", tag)).build());
    if (kind.equals("buzz") || kind.equals("message")) b.addAction(new Notification.Action.Builder(null, "Send love", action(c, "love", tag)).build());
    Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(c.getString(R.string.site) + d.optString("url", "/")), c, Launch.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    manager(c).notify(tag, 0, b.setSmallIcon(R.drawable.small).setColor(c.getColor(R.color.indigo)).setContentTitle(title).setContentText(body).setStyle(new Notification.BigTextStyle().bigText(lines))
        .setWhen(d.optLong("at", System.currentTimeMillis())).setShowWhen(true).setAutoCancel(true)
        .setCategory(kind.equals("buzz") ? Notification.CATEGORY_CALL : kind.equals("message") ? Notification.CATEGORY_MESSAGE : kind.equals("cheer") ? Notification.CATEGORY_SOCIAL : Notification.CATEGORY_REMINDER)
        .setContentIntent(PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)).build());
    shown += n.substring(1);
    Site.prefs(c).edit().putString("shown", shown.length() > 600 ? shown.substring(shown.indexOf(',', shown.length() - 500)) : shown).commit();
    return true;
  }

  private static PendingIntent action(Context c, String what, String tag) { // a reply needs to add its text, so it has to be changeable
    return PendingIntent.getBroadcast(c, 0, new Intent(what, Uri.parse("jaetha:" + tag), c, Act.class), PendingIntent.FLAG_UPDATE_CURRENT | (what.equals("reply") && android.os.Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : what.equals("reply") ? 0 : PendingIntent.FLAG_IMMUTABLE));
  }

  static void clear(Context c, String kind) {
    for (StatusBarNotification s : manager(c).getActiveNotifications()) if (s.getTag() != null && kindOf(s.getTag()).equals(kind)) manager(c).cancel(s.getTag(), s.getId());
  }
}
