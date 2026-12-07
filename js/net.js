'use strict';
/* =========================================================
   CARTES NINJA — réseau pair-à-pair (PeerJS / WebRTC)
   Le serveur public gratuit de PeerJS sert uniquement à la mise
   en relation ; ensuite les deux navigateurs se parlent en direct.
   ========================================================= */
const PREFIX = 'cartes-ninja-v1-';
const GAME_VERSION = 7; // à augmenter à chaque mise à jour (avec les ?v= de index.html)
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const Net = {
  peer: null, conn: null,
  onOpen: null, onMsg: null, onClose: null, onError: null,

  genCode() { let c = ''; for (let i = 0; i < 5; i++) c += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]; return c; },

  available() { return typeof Peer !== 'undefined'; },

  host(onReady) {
    this.destroy();
    const code = this.genCode();
    const peer = new Peer(PREFIX + code, { debug: 1 });
    this.peer = peer;
    peer.on('open', () => onReady(code));
    peer.on('connection', c => {
      if (this.conn && this.conn.open) { c.on('open', () => { c.send(JSON.stringify({ t: 'full' })); setTimeout(() => c.close(), 300); }); return; }
      this.conn = c; this.setup(c);
    });
    peer.on('disconnected', () => { if (this.peer === peer && !peer.destroyed) { try { peer.reconnect(); } catch (e) { /* ignore */ } } });
    peer.on('error', e => {
      if (this.peer !== peer) return;
      if (e.type === 'unavailable-id') { this.host(onReady); return; }
      this.onError && this.onError(e);
    });
  },

  join(code) {
    this.destroy();
    const peer = new Peer({ debug: 1 });
    this.peer = peer;
    peer.on('open', () => {
      const c = peer.connect(PREFIX + code.toUpperCase(), { reliable: true, serialization: 'json' });
      this.conn = c; this.setup(c);
    });
    peer.on('error', e => { if (this.peer === peer) this.onError && this.onError(e); });
  },

  setup(c) {
    c.on('open', () => { if (this.conn === c) this.onOpen && this.onOpen(); });
    c.on('data', d => {
      if (this.conn !== c) return;
      let m = d;
      if (typeof d === 'string') { try { m = JSON.parse(d); } catch (e) { return; } }
      this.lastMsg = performance.now();
      this.onMsg && this.onMsg(m);
    });
    c.on('close', () => { if (this.conn === c) { this.conn = null; this.onClose && this.onClose(); } });
    c.on('error', e => { if (this.conn === c) this.onError && this.onError(e); });
  },

  send(o) {
    if (!this.conn || !this.conn.open) return;
    try { this.conn.send(JSON.stringify(o, (k, v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v)); } catch (e) { /* ignore */ }
  },

  destroy() {
    const p = this.peer, c = this.conn;
    this.peer = null; this.conn = null; this.lastMsg = 0;
    try { if (c) c.close(); } catch (e) { /* ignore */ }
    try { if (p) p.destroy(); } catch (e) { /* ignore */ }
  },

  errorText(e) {
    switch (e && e.type) {
      case 'peer-unavailable': return 'Code introuvable : vérifie le code ou demande à ton pote d\'en recréer un.';
      case 'network': case 'server-error': case 'socket-error': case 'socket-closed': return 'Impossible de joindre le serveur de mise en relation. Vérifie ta connexion Internet.';
      case 'browser-incompatible': return 'Ton navigateur ne gère pas WebRTC. Essaie Chrome, Edge ou Firefox récent.';
      case 'webrtc': return 'La connexion directe a échoué (pare-feu / réseau). Essayez un autre réseau.';
      default: return 'Erreur réseau : ' + ((e && (e.type || e.message)) || 'inconnue');
    }
  },
};
