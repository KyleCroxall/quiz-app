// Settings panel for the TV. Changes are saved on the laptop and pushed live to every phone.
window.Settings = (() => {
  const { esc } = Look;
  // Differences when the quiz runs somewhere other than a laptop (e.g. the Fire TV app sets window.QuizEnv).
  const ENV = window.QuizEnv || {};
  const DEV = ENV.device || 'laptop';
  let el = null, tab = 'look', state = null, lastSig = '', onClose = null, voices = null, musicFiles = [], send = () => {}, admin = false;
  // On the phone admin page, these can't change while a game is running (the server enforces it too).
  const LOCKED_KEYS = ['selectedPacks', 'questionCount', 'lanHost', 'adminPassword', 'musicPacks', 'musicQuestionCount', 'picturePacks', 'pictureQuestionCount', 'logoPacks', 'logoQuestionCount'];
  const locked = () => admin && state && state.phase && state.phase !== 'lobby';

  const field = (label, control, help = '') => `<div class="field"><label>${label}</label><div>${control}</div>${help ? `<small>${help}</small>` : ''}</div>`;
  const toggle = (key, on) => `<label class="switch"><input type="checkbox" data-k="${key}" ${on ? 'checked' : ''}><span></span></label>`;
  const select = (key, val, opts) => `<select data-k="${key}">${opts.map(([v, l, style = '']) => `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''} style="${style}">${esc(l)}</option>`).join('')}</select>`;
  const range = (key, val, min, max, step, fmt) => `<div class="row"><input type="range" data-k="${key}" data-num min="${min}" max="${max}" step="${step}" value="${val}" style="flex:1"><b data-out="${key}" style="min-width:4em;text-align:right">${fmt(val)}</b></div>`;
  const pct = (v) => Math.round(v * 100) + '%';

  function tabs() {
    const s = state.settings;
    switch (tab) {
      case 'look': return `
        ${field('Quiz title', `<input type="text" data-k="title" value="${esc(s.title)}" maxlength="60">`)}
        ${field('Weather in the lobby', `<input type="text" data-k="weatherPlace" value="${esc(s.weatherPlace || '')}" maxlength="60" placeholder="Your town, e.g. Leeds">`, 'Shows the current weather under the title. Leave empty to hide it. (Only the town name is sent, to the free Open-Meteo weather service.)')}
        ${field('TV design', select('design', s.design || 'classic', [['classic', '🎄 Classic'], ['village', '🏘️ Christmas village (new)']]), 'Changes how the TV looks, with matching answer buttons on the phones. You can switch back and forth whenever you like. The village has its own colours, so the theme below only affects Classic and the phones.')}
        ${field('Theme', `<div class="theme-swatches">${Look.THEMES.map((t) => `<button class="swatch ${t.id === s.theme ? 'active' : ''}" data-theme-pick="${t.id}" style="background:${t.bg};${t.id === 'candy' ? 'color:#3a0d12;text-shadow:none' : ''}"><span style="position:absolute;top:.4rem;right:.5rem;width:14px;height:14px;border-radius:50%;background:${t.accent}"></span>${t.name}</button>`).join('')}</div>`)}
        ${field('Heading font', select('headingFont', s.headingFont, Look.HEADING_FONTS.map((f) => [f, f, `font-family:${Look.fontStack(f)}`])), `<span style="font-family:${Look.fontStack(s.headingFont)};font-size:1.6em">Merry Christmas!</span>`)}
        ${field('Question & answer font', select('bodyFont', s.bodyFont, Look.BODY_FONTS.map((f) => [f, f, `font-family:${Look.fontStack(f)}`])), `<span style="font-family:${Look.fontStack(s.bodyFont)};font-size:1.1em">What is the capital of Australia?</span> Lexend and Atkinson Hyperlegible are the easiest to read.`)}
        ${field('TV text size', range('tvScale', s.tvScale, 0.7, 1.6, 0.05, pct))}
        ${field('Settings screen text size', range('menuScale', s.menuScale ?? 1, 0.7, 2.5, 0.05, pct), 'The size of this settings screen.')}
        ${field('Corner buttons size', range('controlsScale', s.controlsScale ?? 1, 0.7, 3, 0.05, pct), 'The round buttons in the bottom-right corner (next, pause, music, settings). Move the mouse to show them.')}
        ${field('Phone text size', range('phoneScale', s.phoneScale, 0.8, 1.8, 0.05, pct), 'Default for every phone. Each person can also adjust their own size from the ⚙️ on their phone.')}
        ${field('Falling snow', toggle('snow', s.snow))}
        ${field('Fairy lights', toggle('lights', s.lights))}`;
      case 'sound': {
        const vOpts = voices ? [...voices.featured.map((v) => [v.id, v.label]), ...voices.others.map((v) => [v.id, v.label])] : [[s.voice, s.voice]];
        return `
        ${field('Background music', select('music', s.music, [...Music.TRACKS.map((t) => [t.id, t.name]), ...musicFiles.map((f) => ['file:' + f, '🎧 ' + f])]),
          ENV.musicHelp || 'Music only plays on the TV. To use your own songs, put MP3 files in the <b>music</b> folder inside the quiz folder.')}
        ${field('Music volume', range('musicVolume', s.musicVolume, 0, 1, 0.05, pct))}
        ${field('Read questions aloud', toggle('voiceEnabled', s.voiceEnabled))}
        ${field('Quizmaster voice', `<div class="row">${select('voice', s.voice, vOpts)}<button class="btn ghost" data-act="test-voice">▶ Test</button></div>`, `Microsoft neural voices, needs internet. If unavailable it falls back to the ${DEV}’s built-in voice.`)}
        ${field('Speaking speed', select('voiceRate', s.voiceRate, [['-20%', 'Slow'], ['-10%', 'Relaxed'], ['-5%', 'Normal (a touch slower)'], ['+0%', 'Normal'], ['+10%', 'Brisk']]))}
        ${field('Read out the options', toggle('readOptions', s.readOptions), '"Is it A: …, B: …, or C: …?"')}
        ${field('Read out a fun fact now and then', toggle('readFacts', s.readFacts))}
        ${field('Characters on the phones', toggle('pals', s.pals !== false), 'Villagers and Christmas characters pop up on everyone’s phones, and a cheeky elf runs from phone to phone. They never cover the answers while someone is choosing.')}
        ${field('Read chat messages aloud', toggle('readChat', s.readChat !== false), 'In the lobby. One message at a time: if lots arrive at once, only the odd one is read, and spam and repeats are skipped.')}
        ${field('Quizmaster banter', toggle('banter', s.banter), 'Fastest finger, "nobody got that one", winning streaks…')}`;
      }
      case 'musicq': {
        const sel = new Set(s.musicPacks || []);
        const mpacks = state.packs.filter((p) => p.type === 'music');
        const total = mpacks.filter((p) => sel.has(p.id)).reduce((a, p) => a + p.count, 0);
        const c = state.songClips || { checked: 0, ready: 0, total: 0, busy: 0 };
        return `
        <p style="margin-top:0">The music quiz has its own <b>🎵 Start music quiz</b> button in the lobby. It plays a few seconds of each song (Apple’s free 30-second previews, found automatically) and everyone picks the song on their phone. <b>${total}</b> songs ticked.</p>
        <div class="pack-list">${mpacks.map((p) => `
          <label class="pack ${sel.has(p.id) ? 'on' : ''}">
            <input type="checkbox" data-mpack="${esc(p.id)}" ${sel.has(p.id) ? 'checked' : ''}>
            <span class="pe">${esc(p.emoji)}</span>
            <span class="pi"><b>${esc(p.name)}</b> <small>${p.count} songs${p.author ? ' · by ' + esc(p.author) : ''}</small><br><small>${esc(p.description || '')}</small></span>
            ${p.builtIn ? '' : `<button class="btn ghost" data-del-pack="${esc(p.id)}" title="Delete">🗑</button>`}
          </label>`).join('') || '<p>No music packs yet.</p>'}</div>
        ${field('Songs per music quiz', select('musicQuestionCount', s.musicQuestionCount || 15, [5, 10, 15, 20, 25, 30, 40, 50].map((n) => [n, n + ' songs'])))}
        ${field('Clip length', select('clipSeconds', s.clipSeconds || 5, [3, 5, 8, 10, 15].map((n) => [n, n + ' seconds'])), 'How much of each song is played before the guessing.')}
        ${field('Show the artist in the answers', toggle('musicShowArtist', s.musicShowArtist), 'Off: just song titles (harder). On: “Billie Jean – Michael Jackson”.')}
        ${field('Song clips', `<div class="row"><span>${c.ready} of ${c.total} songs have a clip ready${c.checked > c.ready ? ` · ${c.checked - c.ready} not on Apple` : ''}${c.busy ? ` · finding ${c.busy} more…` : ''}</span><button class="btn ghost" data-act="prepare-songs">Get them all ready</button></div>`, 'Clips are found in the background (about 20 songs a minute) and remembered. Any song without a clip is skipped. Needs the internet.')}
        <details style="margin-top:1rem"><summary><b>How do I add my own songs?</b></summary>
          <p>Make a spreadsheet with the columns <code>artist</code>, <code>title</code> and <code>year</code> (year is optional), save it as CSV, and import it on the 📚 Question packs tab. It turns up here as a music pack. The answers are the right song plus three other songs from the same pack, so a pack needs at least 4 songs (50 or more works best).</p>
        </details>`;
      }
      case 'picq': {
        const sel = new Set(s.picturePacks || []);
        const ppacks = state.packs.filter((p) => p.type === 'pictures');
        const total = ppacks.filter((p) => sel.has(p.id)).reduce((a, p) => a + p.count, 0);
        const c = state.picturesReady || { checked: 0, ready: 0, total: 0, busy: 0 };
        return `
        <p style="margin-top:0">The picture quiz has its own <b>📸 Start picture quiz</b> button in the lobby. It shows a photo on the TV and everyone picks who it is on their phone. The photos come from Wikipedia (free-to-use ones only), so anyone whose page has no free photo is simply left out. <b>${total}</b> pictures ticked.</p>
        <div class="pack-list">${ppacks.map((p) => `
          <label class="pack ${sel.has(p.id) ? 'on' : ''}">
            <input type="checkbox" data-ppack="${esc(p.id)}" ${sel.has(p.id) ? 'checked' : ''}>
            <span class="pe">${esc(p.emoji)}</span>
            <span class="pi"><b>${esc(p.name)}</b> <small>${p.count} pictures${p.author ? ' · by ' + esc(p.author) : ''}</small><br><small>${esc(p.description || '')}</small></span>
            ${p.builtIn ? '' : `<button class="btn ghost" data-del-pack="${esc(p.id)}" title="Delete">🗑</button>`}
          </label>`).join('') || '<p>No picture packs yet.</p>'}</div>
        ${field('Pictures per picture quiz', select('pictureQuestionCount', s.pictureQuestionCount || 15, [5, 10, 15, 20, 25, 30, 40, 50].map((n) => [n, n + ' pictures'])))}
        ${field('Photos', `<div class="row"><span>${c.ready} of ${c.total} have a photo ready${c.checked > c.ready ? ` · ${c.checked - c.ready} with no free photo (left out)` : ''}${c.busy ? ` · finding ${c.busy} more…` : ''}</span><button class="btn ghost" data-act="prepare-pictures">Check them all</button></div>`, 'Photos are found in the background and checked again every week, so if one is taken off Wikipedia it drops out of the quiz. Needs the internet.')}
        <details style="margin-top:1rem"><summary><b>How do I add my own picture category?</b></summary>
          <p>Make a spreadsheet with a <code>name</code> column (who or what it is, exactly as their Wikipedia page is titled), and optionally <code>wikipedia</code> (the page title, when it’s different from the name, like <i>Prince (musician)</i>) and <code>gender</code> (m or f, so the wrong answers match). Save it as CSV and import it on the 📚 Question packs tab. It turns up here. A category needs at least 4 names (30 or more works best).</p>
        </details>`;
      }
      case 'logoq': {
        const sel = new Set(s.logoPacks || []);
        const lpacks = state.packs.filter((p) => p.type === 'logos');
        const total = lpacks.filter((p) => sel.has(p.id)).reduce((a, p) => a + p.count, 0);
        return `
        <p style="margin-top:0">The logo quiz has its own <b>🏷️ Start logo quiz</b> button in the lobby. It shows a company’s logo on the TV (without the name) and everyone picks the brand on their phone. Logos come from Brandfetch’s free logo service, so it needs the internet. <b>${total}</b> logos ticked.</p>
        <div class="pack-list">${lpacks.map((p) => `
          <label class="pack ${sel.has(p.id) ? 'on' : ''}">
            <input type="checkbox" data-lpack="${esc(p.id)}" ${sel.has(p.id) ? 'checked' : ''}>
            <span class="pe">${esc(p.emoji)}</span>
            <span class="pi"><b>${esc(p.name)}</b> <small>${p.count} logos${p.author ? ' · by ' + esc(p.author) : ''}</small><br><small>${esc(p.description || '')}</small></span>
            ${p.builtIn ? '' : `<button class="btn ghost" data-del-pack="${esc(p.id)}" title="Delete">🗑</button>`}
          </label>`).join('') || '<p>No logo packs yet.</p>'}</div>
        ${field('Logos per logo quiz', select('logoQuestionCount', s.logoQuestionCount || 15, [5, 10, 15, 20, 25, 30, 40, 50].map((n) => [n, n + ' logos'])))}
        <details style="margin-top:1rem"><summary><b>How do I add my own logo category?</b></summary>
          <p>Make a spreadsheet with the columns <code>name</code> (the brand, as it should appear in the answers) and <code>domain</code> (its web address, like <i>nike.com</i>). Save it as CSV and import it on the 📚 Question packs tab. It turns up here. A category needs at least 4 brands (30 or more works best).</p>
        </details>`;
      }
      case 'game': return `
        ${field('Questions per game', select('questionCount', s.questionCount, [5, 10, 15, 20, 25, 30, 40, 50, 75, 100].map((n) => [n, n + ' questions'])))}
        ${field('Time to answer', select('timeLimit', s.timeLimit, [10, 15, 20, 25, 30, 45, 60].map((n) => [n, n + ' seconds'])), 'The timer starts once the question has been read out.')}
        ${field('Show leaderboard', select('scoreboardEvery', s.scoreboardEvery, [[0, 'Only at the end'], [3, 'Every 3 questions'], [5, 'Every 5 questions'], [10, 'Every 10 questions']]))}
        ${field('Answer while it’s read out', toggle('answerDuringReading', s.answerDuringReading), 'On: phones unlock as soon as the question appears, and if everyone answers before it’s finished being read, it skips straight to the answer. Off: phones unlock after the options are read out.')}
        ${field('Messages to the TV', toggle('chat', s.chat !== false), 'On: players can send short messages and stickers from their phones to the TV in the lobby and between rounds (never during a question). Rude words are hidden.')}
        ${field('Auto-advance', toggle('autoAdvance', s.autoAdvance), 'On: the quiz runs itself. Off: press Space / ⏭ to move on after each answer.')}
        ${field('Scoring', select('scoring', s.scoring || 'speed', [['speed', '⚡ Speed & streaks'], ['simple', '✅ 1 point per right answer']]), 'Speed & streaks: right answers score 500–1000 points (faster = more), plus a bonus for 3 or more in a row. 1 point per right answer: classic pub-quiz scoring, speed doesn’t matter. Players can also change this on their phone before joining.')}
        ${(s.scoring || 'speed') === 'speed' ? field('Speed bonus', toggle('speedBonus', s.speedBonus), 'On: 500–1000 points depending on speed. Off: 1000 for every right answer (the streak bonus still applies).') : ''}
        ${field('Question history', `<div class="row"><span>${state.usedCount} questions already asked (they won’t repeat until all are used)</span><button class="btn ghost" data-act="reset-used">Reset</button></div>`)}
        ${field('Scores', `<button class="btn ghost" data-act="reset-scores">Reset everyone’s scores</button>`)}
        ${field('Friends on the phones', `<button class="btn ghost" data-act="reset-friends">Reset everyone’s friends</button>`, 'Empties every phone’s album of the characters they’ve met. A phone that’s off or away is emptied when it next joins.')}
        ${field('Hall of fame', `<div class="row">${toggle('hallOfFame', s.hallOfFame !== false)}<button class="btn ghost" data-act="reset-fame">Start again</button></div>`, 'A podium in the lobby of who has won the most games this Christmas (games with two or more players). It starts fresh each Christmas.')}`;
      case 'packs': {
        const sel = new Set(s.selectedPacks);
        const qpacks = state.packs.filter((p) => !['music', 'pictures', 'logos'].includes(p.type));
        const total = qpacks.filter((p) => sel.has(p.id)).reduce((a, p) => a + p.count, 0);
        return `
        <p style="margin-top:0">Tick the packs to include. Questions are shuffled together. <b>${total}</b> questions selected.</p>
        <div class="pack-list">${qpacks.map((p) => `
          <label class="pack ${sel.has(p.id) ? 'on' : ''}">
            <input type="checkbox" data-pack="${esc(p.id)}" ${sel.has(p.id) ? 'checked' : ''}>
            <span class="pe">${esc(p.emoji)}</span>
            <span class="pi"><b>${esc(p.name)}</b> <small>${p.count} questions${p.author ? ' · by ' + esc(p.author) : ''}</small><br><small>${esc(p.description || p.categories.slice(0, 8).join(' · '))}</small></span>
            ${p.builtIn ? '' : `<button class="btn ghost" data-del-pack="${esc(p.id)}" title="Delete">🗑</button>`}
          </label>`).join('')}
        </div>
        ${ENV.importHint ? ENV.importHint(state) : `<div class="row" style="margin-top:1rem">
          <label class="btn">📥 Import pack…<input type="file" accept=".json,.csv,.txt" multiple data-import hidden></label>
          <a class="btn ghost" href="/packs-template.json" download>JSON template</a>
          <a class="btn ghost" href="/packs-template.csv" download>CSV / Excel template</a>
          <button class="btn ghost" data-act="reload-packs">↻ Reload packs folder</button>
        </div>`}
        <details style="margin-top:1rem"><summary><b>How do I make my own pack?</b></summary>
          <p>Easiest: download the <b>CSV template</b>, open it in Excel or Google Sheets, add one question per row
          (category, question, correct answer, then 1–5 wrong answers, optional fun fact), save as CSV and import it here.</p>
          <p>Or write a JSON file like the template. <code>answer</code> can be the text of the right option, its letter (A–F) or its position (0 = first).
          ${ENV.importHint ? '' : 'You can also drop files straight into the <code>packs/imported</code> folder and press Reload. '}Options are shuffled automatically.</p>
          <p>Tip: ask an AI chatbot to “write 30 pub quiz questions about 80s music as CSV with columns category,question,correct,wrong1,wrong2,wrong3,fact”.</p>
        </details>`;
      }
      case 'connect': return `
        ${field('Phones join at', `<b style="font-size:1.3em">${esc(state.joinUrl)}</b>`, ENV.connectHelp || 'Phones must be on the same Wi-Fi as this laptop. If Windows asked about the firewall when the quiz started, allow it on Private networks.')}
        ${field('Network address', `<select data-k="lanHost" data-net><option value="">Automatic</option></select>`, 'If phones can’t connect, try a different address here (use the one for your Wi-Fi adapter).')}
        ${field('Admin password', `<input type="text" data-k="adminPassword" value="${esc(s.adminPassword ?? '')}" maxlength="40" autocomplete="off">`, `Lets someone change these settings from their phone at <b>${esc((state.joinUrl || '').replace(/\/play$/, '/admin'))}</b> (or ⚙️ on their phone, then 🔐 Quiz settings). Leave it blank to let anyone in. During a game, phones can still change the look and music, but not the questions.`)}
        ${admin ? '' : field(ENV.shortcutsLabel || 'Keyboard shortcuts', ENV.shortcuts || '<kbd>Space</kbd> next &nbsp; <kbd>P</kbd> pause &nbsp; <kbd>M</kbd> music &nbsp; <kbd>S</kbd> settings &nbsp; <kbd>F</kbd> full screen')}`;
    }
    return ENV.renderTab ? ENV.renderTab(tab, state) || '' : '';
  }

  function render() {
    if (!el || !state) return;
    const body = el.querySelector('.body');
    const scroll = body ? body.scrollTop : 0;
    el.innerHTML = `
      <div class="modal">
        <header><h2>${admin ? '🔐 Quiz settings' : '⚙️ Settings'}</h2><button class="btn" data-act="close">Done</button></header>
        <div class="tabs">${[['look', '🎨 Look & text'], ['sound', '🔊 Music & voice'], ['game', '🎮 Game'], ['packs', '📚 Question packs'], ['musicq', '🎵 Music quiz'], ['picq', '📸 Picture quiz'], ['logoq', '🏷️ Logo quiz'], ['connect', '📶 Connection'], ...(ENV.tabs || [])]
          .map(([id, l]) => `<button class="tab ${tab === id ? 'active' : ''}" data-tab="${id}">${l}</button>`).join('')}</div>
        <div class="body">${tabs()}</div>
      </div>`;
    if (locked() && ['game', 'packs', 'musicq', 'picq', 'logoq', 'connect'].includes(tab)) {
      const b = el.querySelector('.body');
      b.insertAdjacentHTML('afterbegin', '<div class="lock-note">🔒 A game is running, so the questions can’t be changed from a phone until it finishes. The look, music and voice can still be changed.</div>');
      b.querySelectorAll(LOCKED_KEYS.map((k) => `[data-k="${k}"]`).concat(['[data-pack]', '[data-mpack]', '[data-ppack]', '[data-lpack]', '[data-del-pack]', '[data-import]', '[data-act="reset-used"]', '[data-act="reset-scores"]', '[data-act="reset-fame"]', '[data-act="reload-packs"]']).join(','))
        .forEach((x) => { x.disabled = true; x.closest('.field, .pack, label.btn')?.classList.add('locked'); });
    }
    el.querySelector('.body').scrollTop = scroll;
    ENV.afterRender?.(tab, el);
    if (tab === 'connect') fetch('/api/network').then((r) => r.json()).then((n) => {
      const sel = el.querySelector('[data-net]');
      if (!sel) return;
      sel.innerHTML = '<option value="">Automatic</option>' + n.addresses.map((a) => `<option value="${a.address}" ${state.settings.lanHost === a.address ? 'selected' : ''}>${a.address} (${esc(a.name)})</option>`).join('');
    });
  }

  // Text boxes (quiz title, admin password) save as you type, a moment after you stop, and straight away
  // when you leave the box or close the settings. On the Fire TV, Back closes the settings without
  // leaving the box first, so waiting for "change" alone would lose what was typed.
  let textTimer = null;
  function saveText(t) {
    clearTimeout(textTimer);
    const k = t.dataset.k, v = t.value;
    if (k === 'title' && !v.trim()) return; // never blank the title
    if (state && state.settings[k] !== v) send({ [k]: v });
  }

  function onInput(e) {
    const t = e.target;
    if (t.type === 'text' && t.dataset.k) {
      if (e.type === 'input') { clearTimeout(textTimer); textTimer = setTimeout(() => saveText(t), 700); }
      else saveText(t);
      return;
    }
    if (e.type === 'input' && t.type !== 'range') return; // checkbox/select are handled on "change"
    if (t.dataset.k) {
      let v = t.type === 'checkbox' ? t.checked : t.value;
      if (t.dataset.num !== undefined || ['questionCount', 'timeLimit', 'scoreboardEvery', 'musicQuestionCount', 'clipSeconds', 'pictureQuestionCount', 'logoQuestionCount'].includes(t.dataset.k)) v = Number(v);
      const out = el.querySelector(`[data-out="${t.dataset.k}"]`);
      if (out) out.textContent = pct(v);
      if (e.type === 'input' && t.type === 'range') { preview(t.dataset.k, v); return; }
      send({ [t.dataset.k]: v });
    } else if (t.dataset.pack) {
      const set = new Set(state.settings.selectedPacks);
      t.checked ? set.add(t.dataset.pack) : set.delete(t.dataset.pack);
      send({ selectedPacks: [...set] });
    } else if (t.dataset.mpack) {
      const set = new Set(state.settings.musicPacks || []);
      t.checked ? set.add(t.dataset.mpack) : set.delete(t.dataset.mpack);
      send({ musicPacks: [...set] });
    } else if (t.dataset.ppack) {
      const set = new Set(state.settings.picturePacks || []);
      t.checked ? set.add(t.dataset.ppack) : set.delete(t.dataset.ppack);
      send({ picturePacks: [...set] });
    } else if (t.dataset.lpack) {
      const set = new Set(state.settings.logoPacks || []);
      t.checked ? set.add(t.dataset.lpack) : set.delete(t.dataset.lpack);
      send({ logoPacks: [...set] });
    } else if (t.dataset.import !== undefined) importFiles(t.files);
  }
  // Live preview while dragging sliders (saved on release).
  function preview(k, v) {
    if (k === 'tvScale') document.body.style.setProperty('--scale', v);
    if (k === 'menuScale') document.body.style.setProperty('--menu-scale', v);
    if (k === 'controlsScale') { document.body.style.setProperty('--controls-scale', v); document.querySelector('.controls')?.classList.remove('idle'); }
    if (k === 'musicVolume') Music.setVolume(v);
  }

  async function importFiles(files) {
    for (const f of files) {
      const content = await f.text();
      const r = await fetch('/api/packs/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ filename: f.name, content }) }).then((r) => r.json());
      if (r.ok) Look.toast(`Imported “${r.name}” – ${r.count} questions 🎉`, 3500);
      else alert(`Couldn’t import ${f.name}:\n\n${r.error}`);
    }
  }

  async function onClick(e) {
    const b = e.target.closest('button, [data-tab]');
    if (e.target === el) return close();
    if (!b) return;
    if (b.dataset.tab) { tab = b.dataset.tab; render(); return; }
    if (b.dataset.themePick) { send({ theme: b.dataset.themePick }); return; }
    if (b.dataset.delPack) {
      e.preventDefault();
      if (confirm('Delete this imported pack?')) await fetch('/api/packs/' + encodeURIComponent(b.dataset.delPack), { method: 'DELETE' });
      return;
    }
    switch (b.dataset.act) {
      case 'close': return close();
      case 'test-voice': return window.Host?.speak(`Hello! I'm your quizmaster for ${state.settings.title}. Question one: what do you call a reindeer with no eyes? No idea!`);
      case 'reset-used': await fetch('/api/used/reset', { method: 'POST' }); return Look.toast('Question history cleared');
      case 'reset-fame': if (confirm('Clear the hall of fame (everyone’s wins this Christmas)?')) { await fetch('/api/fame/reset', { method: 'POST' }); Look.toast('Hall of fame cleared'); } return;
      case 'reset-scores': {
        if (!confirm('Reset everyone’s scores to zero?')) return;
        window.Host?.emit('host:resetScores');
        // The lobby's podium counts games won, not points, so it's kept unless they want that gone too.
        const podium = state.settings.hallOfFame !== false && (state.phase !== 'lobby' || state.fame);
        const both = podium && confirm('Clear the Christmas champions podium too (everyone’s wins)?');
        if (both) await fetch('/api/fame/reset', { method: 'POST' });
        if (state.phase === 'final') window.Host?.emit('host:end'); // that game's over: back to the lobby
        return Look.toast(both ? 'Scores and champions cleared' : 'Everyone’s back to zero');
      }
      case 'reset-friends': if (confirm('Empty everyone’s album of friends? They’ll have to meet them all again.')) { send({ palsReset: Date.now() }); Look.toast('Everyone’s friends have been reset'); } return;
      case 'reload-packs': await fetch('/api/packs/reload', { method: 'POST' }); return Look.toast('Packs reloaded');
      case 'prepare-pictures': await fetch('/api/pictures/prepare', { method: 'POST' }); return Look.toast('Checking the photos in the background…');
      case 'prepare-songs': await fetch('/api/songs/prepare', { method: 'POST' }); return Look.toast('Finding the song clips in the background…');
      default: ENV.onAct?.(b.dataset.act, b);
    }
  }

  function open() {
    if (el) return;
    el = document.createElement('div');
    el.className = 'modal-back settings-modal';
    el.addEventListener('change', onInput);
    el.addEventListener('input', onInput);
    el.addEventListener('click', onClick);
    document.body.appendChild(el);
    if (!voices) fetch('/api/voices').then((r) => r.json()).then((v) => { voices = v; if (tab === 'sound') render(); }).catch(() => {});
    fetch('/api/music').then((r) => r.json()).then((f) => { musicFiles = f; if (tab === 'sound') render(); }).catch(() => {});
    render();
  }
  function close() {
    if (!el) return;
    el.querySelectorAll('input[type="text"][data-k]').forEach(saveText); // keep anything typed but not yet saved
    el.remove(); el = null; onClose?.();
  }

  return {
    init(fn, closed, opts = {}) { send = fn; onClose = closed; admin = !!opts.admin; },
    open, close, toggle: () => (el ? close() : open()),
    isOpen: () => !!el,
    update(s) {
      state = s;
      // Only redraw when something shown here changed, and never while typing.
      const sig = JSON.stringify([s.settings, s.packs, s.usedCount, s.joinUrl, s.songClips, s.picturesReady, admin && s.phase !== 'lobby']);
      if (sig === lastSig) return;
      lastSig = sig;
      if (el && !(document.activeElement && document.activeElement.type === 'text' && el.contains(document.activeElement))) render();
    },
  };
})();
