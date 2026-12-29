package app.jaetha;

import android.app.Notification;
import android.app.RemoteInput;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

import org.json.JSONObject;

import java.io.IOException;

/** The buttons on a notification, and the moments when the line has to be started again: restart, update, and every 15 minutes. */
public class Act extends BroadcastReceiver {
  @Override
  public void onReceive(Context c, Intent intent) {
    String what = String.valueOf(intent.getAction());
    if (!what.equals("reply") && !what.equals("love") && !what.equals("back")) {
      if (Site.prefs(c).getBoolean("linked", false)) Listener.start(c);
      return;
    }
    String tag = intent.getData().getSchemeSpecificPart();
    Bundle typed = RemoteInput.getResultsFromIntent(intent);
    String text = what.equals("love") ? "\u2764\uFE0F" : typed == null ? "" : String.valueOf(typed.getCharSequence("text")).trim();
    String body = text.length() > 500 ? text.substring(0, 500) : text;
    if (!what.equals("back") && body.isEmpty()) return;
    PendingResult hold = goAsync();
    new Thread(() -> {
      try {
        if (tag.startsWith("buzz")) Site.post(c, "buzz/seen", "{\"id\":" + tag.substring(4) + "}");
        if (what.equals("back")) Site.post(c, "buzz", "{\"kind\":6}"); else Site.post(c, "note", "{\"body\":" + JSONObject.quote(body) + "}");
        Alerts.manager(c).cancel(tag, 0);
      } catch (IOException e) {
        Alerts.manager(c).notify(tag, 0, new Notification.Builder(c, Alerts.channel(c, "message")).setSmallIcon(R.drawable.small).setContentTitle(what.equals("back") ? "Your buzz wasn't sent" : "Your message wasn't sent").setContentText(what.equals("back") ? "Open Jaetha and try again." : body).build());
      } finally { hold.finish(); }
    }).start();
  }
}
