/* Friends, presence and live co-op parties through the page's shared room. Works offline without them. */
(function () {
  const PR = (window.PR = window.PR || {});
  const N = (PR.net = { room: null, party: null, user: null, db: null, me: null, friends: [], lobby: [], peers: [], seenKills: new Set(), names: {}, ready: false });
  const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  PR.LS = LS;
  const use = (n) => (window.claude && window.claude.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null));

  N.init = async function () {
    N.friends = LS.get('pr_friends', []);
    const [room, user, db] = await Promise.all([use('room'), use('user'), use('db')]);
    N.room = room; N.user = user; N.db = db;
    if (user) { try { N.me = await user.id(); } catch (e) {} }
    if (db && N.me) {
      try { const snap = await db.collection('data/users/' + N.me).doc('friends').get(); if (snap.exists) { const ids = (snap.data().ids || []).filter(x => typeof x === 'string'); N.friends = Array.from(new Set(ids.concat(N.friends.filter(f => typeof f === 'string')))); } } catch (e) {}
    }
    if (room) {
      room.onPeers(ch => { N.lobby = ch.peers.filter(p => p.kind === 'viewer'); N.refreshNames(); PR.ui && PR.ui.friendsDirty(); }, () => { N.room = null; });
      N.lobbyPresence();
    }
    N.ready = true; PR.ui && PR.ui.friendsDirty();
  };
  N.lobbyPresence = function () { if (!N.room) return; const g = PR.game; N.room.presence({ nm: (g.look.name || 'Wanderer').slice(0, 18), rk: g.rank, party: N.party ? N.party.name : null, uid: N.me || null }).catch(() => {}); };
  N.saveFriends = function () {
    LS.set('pr_friends', N.friends);
    if (N.db && N.me) N.db.collection('data/users/' + N.me).doc('friends').set({ ids: N.friends }).catch(() => {});
  };
  N.addFriend = function (id) { if (!id || N.friends.includes(id)) return; N.friends.push(id); N.saveFriends(); N.refreshNames(); PR.ui.friendsDirty(); };
  N.removeFriend = function (id) { N.friends = N.friends.filter(f => f !== id); N.saveFriends(); PR.ui.friendsDirty(); };
  N.refreshNames = async function () {
    if (!N.user || !N.user.profiles) return; const ids = Array.from(new Set(N.friends.concat(N.lobby.map(p => p.by).filter(Boolean))));
    if (!ids.length) return; try { const ps = await N.user.profiles(ids); for (const id of ids) if (ps && ps[id]) N.names[id] = ps[id].name || ''; PR.ui.friendsDirty(); } catch (e) {}
  };
  N.search = async function (q) { if (!N.user || !N.user.search) return null; try { const r = await N.user.search(q || ''); return (Array.isArray(r) ? r : (r && r.results) || []).slice(0, 8); } catch (e) { return []; } };

  // ---------- party ----------
  N.makeCode = () => { const w = ['jade', 'lotus', 'tiger', 'crane', 'storm', 'ember', 'river', 'peak', 'moon', 'dragon']; return w[Math.floor(Math.random() * w.length)] + '-' + (100 + Math.floor(Math.random() * 900)); };
  N.joinParty = async function (code) {
    code = String(code || '').toLowerCase().replace(/^pr-/, '').replace(/[^a-z0-9_.-]/g, '').slice(0, 40); if (!code) return 'Type a party code first';
    if (!N.room || !N.room.join) return 'Live co-op needs this game opened from its Claude link while signed in';
    try { if (N.party) await N.party.leave(); } catch (e) {}
    try { N.party = await N.room.join('pr-' + code); } catch (e) { N.party = null; return 'Could not join that party right now'; }
    N.partyCode = code; N.seenKills.clear();
    N.party.onPeers(ch => { N.peers = ch.peers.filter(p => !p.sameTab && p.kind === 'viewer'); N.onPeerData(); PR.ui.friendsDirty(); }, () => { N.party = null; N.peers = []; PR.ui.friendsDirty(); });
    N.lobbyPresence(); PR.ui.friendsDirty(); return null;
  };
  N.leaveParty = async function () { try { if (N.party) await N.party.leave(); } catch (e) {} N.party = null; N.peers = []; N.partyCode = null; N.lobbyPresence(); PR.ui.friendsDirty(); PR.game.clearPeers(); };
  let lastSend = 0; N.kills = []; N.sup = 0; N.bat = null;
  N.tick = function (now) {
    if (!N.party || now - lastSend < 90) return; lastSend = now; const g = PR.game, p = g.player;
    const L = g.look; N.party.presence({ nm: (L.name || 'Wanderer').slice(0, 18), lk: [L.skin, L.hair, L.hairColor, L.outfit, L.weapon, L.aura],
      x: +p.x.toFixed(2), z: +p.z.toFixed(2), yaw: +p.yaw.toFixed(2), mv: +p.move.toFixed(2), act: p.act || '', st: p.step || 0, hp: Math.round(p.hp / p.maxHp * 100), rk: g.rank,
      kills: N.kills.slice(-40), sup: N.sup, chg: g.charging ? 1 : 0, bat: N.bat }).catch(() => {});
  };
  N.reportKill = function (id) { if (!N.party) return; N.kills.push(id); if (N.kills.length > 60) N.kills.splice(0, 20); };
  const supSeen = {};
  N.onPeerData = function () {
    for (const p of N.peers) {
      const d = p.presence || {}; if (Array.isArray(d.kills)) for (const id of d.kills) { if (typeof id !== 'string') continue; const key = p.peer + id; if (!N.seenKills.has(key)) { N.seenKills.add(key); PR.combat.killById(id); } }
      if (typeof d.sup === 'number' && supSeen[p.peer] !== undefined && d.sup !== supSeen[p.peer]) PR.game.peerSuper(p);
      if (typeof d.sup === 'number') supSeen[p.peer] = d.sup;
      if (d.bat && typeof d.bat.seed === 'string') PR.game.peerBattalion(d.bat);
    }
  };
})();
