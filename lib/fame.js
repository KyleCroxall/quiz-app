// Hall of fame: who has won the most games this Christmas, kept in data/fame.json between games.
const fs = require('fs');
const path = require('path');

// January to June still count as last Christmas.
const seasonNow = () => { const d = new Date(); return d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1; };
const keyOf = (name) => String(name || '').trim().toLowerCase();

module.exports = function fame(dataDir) {
  const file = path.join(dataDir, 'fame.json');
  let data;
  const fresh = () => ({ season: seasonNow(), games: 0, players: {}, best: null });
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { data = fresh(); }
  const save = () => { try { fs.writeFileSync(file, JSON.stringify(data, null, 2)); } catch {} };
  const check = () => { if (data.season !== seasonNow()) { data = fresh(); save(); } };

  return {
    /** Records a finished game (players sorted best first). Returns each winner's win count, or null if it didn't count. */
    record(list) {
      check();
      if (list.length < 2 || !(list[0].score > 0)) return null; // a game on your own, or nobody scored, doesn't count
      data.games++;
      const wins = {};
      for (const p of list) {
        const k = keyOf(p.name); if (!k) continue;
        const e = data.players[k] || (data.players[k] = { name: p.name, avatar: p.avatar, wins: 0, games: 0 });
        e.name = p.name; e.avatar = p.avatar; e.games++;
        if (p.score === list[0].score) { e.wins++; wins[p.name] = e.wins; }
      }
      if (!data.best || list[0].score > data.best.score) data.best = { name: list[0].name, score: list[0].score };
      save();
      return wins;
    },
    /** The top three for the lobby podium, or null before anyone has won. */
    view() {
      check();
      const top = Object.values(data.players).filter((p) => p.wins > 0)
        .sort((a, b) => b.wins - a.wins || a.games - b.games).slice(0, 3);
      return top.length ? { season: data.season, games: data.games, top, best: data.best } : null;
    },
    reset() { data = fresh(); save(); },
  };
};
