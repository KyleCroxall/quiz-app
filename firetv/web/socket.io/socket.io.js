// Fire TV edition: a tiny stand-in for the Socket.IO client, speaking plain WebSockets to the
// quiz server running on the Fire TV. Same API as the bits the quiz uses: io(), on(), emit(..., ack).
(function () {
  function Socket() {
    this.handlers = {};
    this.acks = {};
    this.seq = 0;
    this.connected = false;
    this.queue = [];
    this.retry = 500;
    this.lastHeard = 0;
    this.open();
    var self = this;
    setInterval(function () {
      if (!self.ws || self.ws.readyState !== 1) return;
      if (Date.now() - self.lastHeard > 25000) { try { self.ws.close(); } catch (e) {} return; }
      self.raw({ t: 'ping' });
    }, 10000);
  }

  Socket.prototype.open = function () {
    var self = this;
    var ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
    this.ws = ws;
    ws.onopen = function () {
      self.connected = true;
      self.retry = 500;
      self.lastHeard = Date.now();
      self.fire('connect');
      var q = self.queue.splice(0);
      for (var i = 0; i < q.length; i++) ws.send(q[i]);
    };
    ws.onmessage = function (e) {
      self.lastHeard = Date.now();
      var m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m.t === 'ev') self.fire(m.e, m.d);
      else if (m.t === 'ack') {
        var f = self.acks[m.id];
        delete self.acks[m.id];
        if (f) f(m.d);
      }
    };
    ws.onclose = function () {
      if (self.ws !== ws) return;
      var was = self.connected;
      self.connected = false;
      if (was) self.fire('disconnect');
      setTimeout(function () { self.open(); }, self.retry);
      self.retry = Math.min(self.retry * 2, 4000);
    };
    ws.onerror = function () {};
  };

  Socket.prototype.fire = function (name, data) {
    var list = this.handlers[name] || [];
    for (var i = 0; i < list.length; i++) {
      try { list[i](data); } catch (e) { console.error(e); }
    }
  };

  Socket.prototype.raw = function (msg) {
    var s = JSON.stringify(msg);
    if (this.ws && this.ws.readyState === 1) this.ws.send(s);
    else if (msg.t !== 'ping') this.queue.push(s);
  };

  Socket.prototype.on = function (name, fn) {
    (this.handlers[name] = this.handlers[name] || []).push(fn);
    return this;
  };

  Socket.prototype.emit = function (name, data, ack) {
    var msg = { t: 'ev', e: name, d: data === undefined ? null : data };
    if (typeof ack === 'function') { msg.id = ++this.seq; this.acks[msg.id] = ack; }
    this.raw(msg);
    return this;
  };

  window.io = function () { return new Socket(); };
})();
