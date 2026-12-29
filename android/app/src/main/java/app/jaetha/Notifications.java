package app.jaetha;

import android.app.Notification;

import com.google.androidbrowserhelper.trusted.DelegationService;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The second route: alerts that came through the browser, because this app's own line was down. */
public class Notifications extends DelegationService {
  private static final Pattern NUMBERED = Pattern.compile("([a-z]+\\d*)~(\\d+)$"); // see push() in server.js

  @Override
  public boolean onNotifyNotificationWithChannel(String tag, int id, Notification n, String channelName) {
    Listener.start(this);
    Matcher m = NUMBERED.matcher(String.valueOf(tag));
    if (m.find()) {
      long number = Long.parseLong(m.group(2));
      String kind = Alerts.kindOf(m.group(1));
      try {
        boolean shown = Alerts.show(this, new JSONObject().put("n", number).put("tag", m.group(1)).put("kind", kind).put("title", n.extras.getCharSequence(Notification.EXTRA_TITLE, "Jaetha").toString()).put("body", n.extras.getCharSequence(Notification.EXTRA_TEXT, "").toString()).put("url", kind.equals("message") ? "/#msgs" : "/"));
        if (shown) new Thread(() -> { try { Site.post(this, "phone/got", "{\"n\":" + number + "}"); } catch (IOException e) { /* the server sends it again, and it isn't shown twice */ } }).start();
        return shown;
      } catch (JSONException e) { throw new AssertionError(e); }
    }
    String kind = Alerts.kindOf(tag);
    if (!Alerts.allowed(this, kind)) return false;
    Alerts.manager(this).notify(tag, id, Notification.Builder.recoverBuilder(this, n).setChannelId(Alerts.channel(this, kind)).build());
    return true;
  }
}
