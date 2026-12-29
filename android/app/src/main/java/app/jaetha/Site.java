package app.jaetha;

import android.content.Context;
import android.content.SharedPreferences;

import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;

/** Talks to the server with this phone's own secret key. The page links the key to whoever is signed in. */
final class Site {
  static SharedPreferences prefs(Context c) { return c.getSharedPreferences("phone", 0); }

  static synchronized String key(Context c) {
    String key = prefs(c).getString("key", null);
    if (key == null) {
      byte[] bytes = new byte[32];
      new SecureRandom().nextBytes(bytes);
      StringBuilder hex = new StringBuilder();
      for (byte b : bytes) hex.append(String.format("%02x", b));
      prefs(c).edit().putString("key", key = hex.toString()).commit();
    }
    return key;
  }

  static HttpURLConnection open(Context c, String route) throws IOException {
    HttpURLConnection line = (HttpURLConnection) new URL(c.getString(R.string.site) + "/api/" + route).openConnection();
    line.setRequestProperty("X-Phone", key(c));
    line.setConnectTimeout(15000);
    line.setReadTimeout(20000);
    return line;
  }

  static void post(Context c, String route, String json) throws IOException {
    HttpURLConnection line = open(c, route);
    try {
      line.setDoOutput(true);
      line.setRequestProperty("Content-Type", "application/json");
      line.getOutputStream().write(json.getBytes(StandardCharsets.UTF_8));
      if (line.getResponseCode() != 200) throw new IOException("" + line.getResponseCode());
    } finally { line.disconnect(); }
  }
}
