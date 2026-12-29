// Talks to server.js. Ticks are kept on the phone until the server has them,
// so tapping works with no signal and catches up later.
class Store {
  constructor() {
    this.state = null; this.busy = false; this.onError = () => {}; this.onSignedOut = () => {};
    this.pending = this.read("sbs-pending") || {};
  }
  read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
  write(k, v) { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch { /* private mode */ } }

  async call(path, body) {
    let res;
    try {
      res = await fetch(`/api/${path}`, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    } catch { throw Object.assign(new Error("No connection right now. Please try again in a moment."), { offline: true }); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || "The server isn't answering. Please try again."), { status: res.status, offline: res.status >= 502 });
    return data;
  }
  async load() {
    try {
      this.state = await this.call("state");
      this.write("sbs-state", this.state);
    } catch (e) {
      if (e.status === 401) { this.forget(); return null; }
      if (!e.offline || !(this.state ||= this.read("sbs-state"))) throw e;
    }
    this.state = { buzzes: [], buzzKinds: [], moods: [{}, {}], dates: [], ...this.state }; // a copy kept by an older version may lack these
    for (const [day, p] of Object.entries(this.pending)) this.apply(day, p);
    return this.state;
  }
  forget() { this.state = null; this.pending = {}; this.write("sbs-state"); this.write("sbs-pending"); }

  apply(day, p) {
    const on = this.state.members[this.state.me].habits.filter((h) => h.on);
    this.state.logs[this.state.me][day] = { p, total: on.length, done: on.filter((h) => (p[h.id] || 0) >= h.target).length };
  }
  saveLog(day, p) {
    this.apply(day, p);
    this.pending[day] = p;
    this.write("sbs-pending", this.pending);
    return this.flush();
  }
  // One request at a time, so quick taps can't arrive out of order.
  async flush() {
    if (this.busy) return;
    this.busy = true;
    try {
      for (let day; (day = Object.keys(this.pending)[0]);) {
        const p = this.pending[day];
        try { await this.call("log", { day, p }); }
        catch (e) { if (e.status === 401) { this.forget(); this.onSignedOut(); return; } if (e.status !== 400) throw e; this.onError(e.message); }
        if (this.pending[day] === p) delete this.pending[day];
        this.write("sbs-pending", this.pending);
      }
      this.onError(null);
    } catch { this.onError("You're offline. Your ticks are safe on this device and will sync when you're back.", () => this.flush()); }
    finally { this.busy = false; }
  }
  // Listens only while the app is on screen, which is also how the partner sees you're here.
  watch(onChange, onTyping) {
    let timer, first = true, es;
    const poke = () => { clearTimeout(timer); timer = setTimeout(onChange, 200); };
    const connect = () => {
      es = new EventSource("/api/events");
      es.onmessage = (e) => e.data === "typing" ? onTyping() : poke();
      es.onopen = () => { if (!first) { this.flush(); poke(); } first = false; };
    };
    if (!document.hidden) connect();
    document.addEventListener("visibilitychange", () => { if (document.hidden) es?.close(); else if (!es || es.readyState === EventSource.CLOSED) { first = false; connect(); } });
    // The browser's own "back online" signal isn't reliable, so keep trying.
    setInterval(() => {
      if (Object.keys(this.pending).length) this.flush();
      if (!document.hidden && (!es || es.readyState === EventSource.CLOSED)) { first = false; connect(); }
    }, 5000);
  }
}
