package app.jaetha;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.nio.charset.StandardCharsets;

/** Keeps this phone's own line to the server open while the app is closed, so alerts don't depend on the browser being awake. */
public class Listener extends Service {
  private final Object pause = new Object();
  private volatile boolean stopped;
  private volatile HttpURLConnection line;
  private volatile String told;
  private Thread worker;
  private Network network;
  private PowerManager.WakeLock awake;
  private final ConnectivityManager.NetworkCallback onNetwork = new ConnectivityManager.NetworkCallback() {
    @Override public void onAvailable(Network n) { // Wi-Fi to mobile data, or back from no signal: the old line is dead
      if (network != null && !n.equals(network)) drop();
      network = n;
      synchronized (pause) { pause.notifyAll(); }
    }
  };

  static void start(Context c) {
    try { c.startForegroundService(new Intent(c, Listener.class)); }
    catch (RuntimeException e) { /* Android can refuse this in the background; the next alarm or opening the app tries again */ }
  }

  @Override
  public void onCreate() {
    awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "jaetha:alert");
    awake.setReferenceCounted(false);
    getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(onNetwork);
    getSystemService(AlarmManager.class).setInexactRepeating(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + AlarmManager.INTERVAL_FIFTEEN_MINUTES, AlarmManager.INTERVAL_FIFTEEN_MINUTES,
        PendingIntent.getBroadcast(this, 0, new Intent("check", null, this, Act.class), PendingIntent.FLAG_IMMUTABLE)); // starts it again if the phone stopped it
  }

  @Override
  public int onStartCommand(Intent intent, int flags, int id) {
    NotificationChannel quiet = new NotificationChannel("line", "Staying connected", NotificationManager.IMPORTANCE_MIN);
    quiet.setShowBadge(false);
    Alerts.manager(this).createNotificationChannel(quiet);
    Notification n = new Notification.Builder(this, "line").setSmallIcon(R.drawable.small).setColor(getColor(R.color.indigo)).setContentTitle("Ready to ring").setContentText("Keeps buzzes and messages coming when Jaetha is closed.")
        .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, Launch.class), PendingIntent.FLAG_IMMUTABLE)).build();
    if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_REMOTE_MESSAGING); else startForeground(1, n);
    if (worker == null || !worker.isAlive()) (worker = new Thread(this::listen)).start();
    else { synchronized (pause) { pause.notifyAll(); } new Thread(this::report).start(); }
    return START_STICKY;
  }

  private void listen() {
    int wait = 2000, refused = 0;
    while (!stopped) {
      try {
        HttpURLConnection c = line = Site.open(this, "phone/listen");
        c.setRequestProperty("Accept-Encoding", "identity");
        c.setReadTimeout(130000); // the server says something every 50 seconds
        int code = c.getResponseCode();
        if (code == 401) { // nobody is signed in here (yet)
          if (++refused > 100) { Site.prefs(this).edit().putBoolean("linked", false).apply(); stopSelf(); return; }
          wait = Math.min(wait, 10000);
        }
        if (code != 200) throw new IOException("" + code);
        refused = 0; wait = 2000; told = null;
        Site.prefs(this).edit().putBoolean("linked", true).apply();
        report();
        BufferedReader in = new BufferedReader(new InputStreamReader(c.getInputStream(), StandardCharsets.UTF_8));
        for (String s; !stopped && (s = in.readLine()) != null; ) {
          if (s.isEmpty()) continue;
          awake.acquire(15000);
          if (s.startsWith("data: ")) take(s.substring(6)); else report();
        }
      } catch (IOException e) { /* try again below */ }
      drop();
      synchronized (pause) { try { if (!stopped) pause.wait(wait); } catch (InterruptedException e) { return; } }
      wait = Math.min(wait * 2, 60000);
    }
  }

  private void take(String s) throws IOException {
    try {
      JSONObject d = new JSONObject(s);
      if (d.has("clear")) Alerts.clear(this, d.getString("clear"));
      else if (Alerts.show(this, d)) Site.post(this, "phone/got", "{\"n\":" + d.getLong("n") + "}");
    } catch (JSONException e) { /* from a newer server: leave it to the browser's route */ }
  }

  // Lets the page show whether this phone may ring and keep running.
  private void report() {
    boolean bell = Alerts.allowed(this, "message") && Alerts.allowed(this, "buzz"), battery = getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName());
    String now = "{\"bell\":" + bell + ",\"battery\":" + battery + "}";
    if (now.equals(told)) return;
    try { Site.post(this, "phone/state", now); told = now; } catch (IOException e) { /* said again with the next sign of life */ }
  }

  private void drop() { HttpURLConnection c = line; line = null; if (c != null) c.disconnect(); }

  @Override
  public void onDestroy() {
    stopped = true;
    getSystemService(ConnectivityManager.class).unregisterNetworkCallback(onNetwork);
    synchronized (pause) { pause.notifyAll(); }
    new Thread(this::drop).start(); // closing a line isn't allowed on the main thread
  }

  @Override public IBinder onBind(Intent intent) { return null; }
}
