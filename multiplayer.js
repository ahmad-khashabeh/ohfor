/* ==========================================================================
   7. نظام اللعب الجماعي أونلاين (PeerJS WebRTC - غرفة بمضيف وضيوف)
   ========================================================================== */
var MP = (function () {
  var MAX_PLAYERS = 8;
  var PEER_PREFIX = 'ihfar-room-';

  var state = {
    active: false,
    isHost: false,
    inLobby: false,
    roomCode: '',
    myId: '',
    myName: '',
    myColorId: 'white',
    catIdx: -1,
    players: [],
    rivalVisuals: {},
    awaitingGuess: false,
    missHandledForRound: false,

    peer: null,
    hostConn: null,
    conns: {},
    peerRateLimits: {},

    /* بيانات المضيف لإدارة الجولة */
    hostPlayerData: {},
    hostDeck: [],
    hostRound: 0,
    hostCatIdx: -1,
    hostInRoundSummary: false,
    hostSummaryWillFinish: false,
    hostRoundTimer: null,
    hostAdvanceTimer: null,
    guessLockTimer: null,
    missAckTimer: null,
    connectTimeout: null
  };

  try {
    var savedName = localStorage.getItem('dig-rare-mp-name');
    if (savedName) state.myName = savedName;
    var savedColor = localStorage.getItem('dig-rare-mp-color');
    if (savedColor) state.myColorId = savedColor;
  } catch (e) {}

  /* إنشاء بطاقة ملخص الجولة أسفل الشاشة وتنسيقاتها تلقائياً */
  function ensureRoundSummaryUI() {
    if (!document.getElementById('mp-round-summary-style')) {
      var st = document.createElement('style');
      st.id = 'mp-round-summary-style';
      st.textContent =
        '.round-summary-card{' +
          'pointer-events:auto;' +
          'width:min(540px,94vw);' +
          'background:var(--cream);' +
          'border:2.5px solid var(--ink);' +
          'border-radius:16px;' +
          'box-shadow:0 5px 0 var(--ink);' +
          'padding:12px 16px;' +
          'display:flex;' +
          'flex-direction:column;' +
          'gap:8px;' +
          'animation:popSummaryUp .25s ease;' +
        '}' +
        '@keyframes popSummaryUp{' +
          'from{transform:translateY(18px);opacity:0;}' +
          'to{transform:translateY(0);opacity:1;}' +
        '}' +
        '.rs-header{' +
          'display:flex;' +
          'align-items:center;' +
          'justify-content:space-between;' +
          'gap:8px;' +
        '}' +
        '.rs-title{' +
          'font-family:var(--display);' +
          'font-size:22px;' +
          'line-height:1.1;' +
          'color:var(--ink);' +
        '}' +
        '.rs-alive-pill{' +
          'background:var(--cream-dark);' +
          'border:1.5px solid var(--ink);' +
          'border-radius:999px;' +
          'padding:1px 10px;' +
          'font-size:11.5px;' +
          'font-weight:800;' +
        '}' +
        '.rs-list{' +
          'display:flex;' +
          'flex-direction:column;' +
          'gap:5px;' +
          'max-height:165px;' +
          'overflow-y:auto;' +
          'overscroll-behavior:contain;' +
          'padding-left:2px;' +
        '}' +
        '.rs-row{' +
          'background:#fff;' +
          'border:1.5px solid var(--ink);' +
          'border-radius:10px;' +
          'padding:5px 10px;' +
          'display:flex;' +
          'align-items:center;' +
          'justify-content:space-between;' +
          'gap:8px;' +
          'font-size:13px;' +
          'font-weight:800;' +
        '}' +
        '.rs-row.first{' +
          'background:#fff4c2;' +
          'border-width:2px;' +
        '}' +
        '.rs-row.me{' +
          'box-shadow:inset 0 0 0 1.5px var(--orange);' +
        '}' +
        '.rs-row.eliminated{' +
          'opacity:0.68;' +
          'background:#f3ece2;' +
        '}' +
        '.rs-left{' +
          'display:flex;' +
          'align-items:center;' +
          'gap:7px;' +
          'min-width:0;' +
        '}' +
        '.rs-rank{' +
          'min-width:26px;' +
          'font-weight:900;' +
          'text-align:center;' +
        '}' +
        '.rs-info{' +
          'display:flex;' +
          'flex-direction:column;' +
          'min-width:0;' +
        '}' +
        '.rs-name{' +
          'white-space:nowrap;' +
          'overflow:hidden;' +
          'text-overflow:ellipsis;' +
        '}' +
        '.rs-sub{' +
          'font-size:11px;' +
          'font-weight:700;' +
          'color:#6e5d50;' +
        '}' +
        '.rs-sub.gain{' +
          'color:var(--good);' +
        '}' +
        '.rs-sub.miss{' +
          'color:var(--bad);' +
        '}' +
        '.rs-meters{' +
          'font-size:15px;' +
          'font-weight:900;' +
          'color:var(--orange-dark);' +
          'white-space:nowrap;' +
          'font-variant-numeric:tabular-nums;' +
        '}' +
        '.rs-footer{' +
          'display:flex;' +
          'align-items:center;' +
          'justify-content:center;' +
          'padding-top:2px;' +
        '}';
      document.head.appendChild(st);
    }

    var card = $('mpRoundSummaryCard');
    if (!card) {
      var wrapper = document.querySelector('.q-wrapper');
      if (!wrapper) return null;
      card = document.createElement('section');
      card.className = 'round-summary-card';
      card.id = 'mpRoundSummaryCard';
      card.hidden = true;
      card.innerHTML =
        '<div class="rs-header">' +
          '<div class="rs-title" id="rsTitle">📊 ترتيب اللاعبين</div>' +
          '<span class="rs-alive-pill" id="rsAlivePill">المتبقون: 0</span>' +
        '</div>' +
        '<div class="rs-list" id="rsList"></div>' +
        '<div class="rs-footer">' +
          '<button type="button" class="action-btn primary small" id="btnNextOnlineRound" hidden>الجولة التالية 🚀</button>' +
          '<div class="subtitle-pill" id="rsGuestWaitNote" hidden>⏳ بانتظار المضيف لبدء الجولة التالية...</div>' +
        '</div>';
      wrapper.appendChild(card);

      $('btnNextOnlineRound').addEventListener('click', function () {
        hostAdvanceFromSummary();
      });
    }
    return card;
  }
  ensureRoundSummaryUI();

  function hideRoundSummaryCard() {
    var card = $('mpRoundSummaryCard');
    if (card) card.hidden = true;
  }

  function populateCategorySelects() {
    var selects = [$('mpCatSelect'), $('mpLobbyCatSelect')];
    selects.forEach(function (sel) {
      if (!sel) return;
      sel.innerHTML = '';
      var optAll = document.createElement('option');
      optAll.value = '-1';
      optAll.textContent = 'عشوائي (كل الفئات)';
      sel.appendChild(optAll);

      CATS.forEach(function (c, idx) {
        var opt = document.createElement('option');
        opt.value = String(idx);
        opt.textContent = c.n + ' (' + c.totalCount + ')';
        sel.appendChild(opt);
      });
    });
  }
  populateCategorySelects();

  if ($('mpNameInput') && state.myName) {
    $('mpNameInput').value = state.myName;
  }

  function setStatusMsg(text, isErr) {
    var el = $('mpStatusMsg');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'feedback-msg' + (isErr === false ? '' : ' err');
  }

  function setLobbyNotice(text, isErr) {
    var el = $('mpLobbyNotice');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'feedback-msg' + (isErr ? ' err' : '');
  }

  function sanitizePlayerName(rawName) {
    return String(rawName || '')
      .replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 14) || 'حفّار';
  }

  function getUniquePlayerName(rawName, excludeId) {
    var base = sanitizePlayerName(rawName);
    var exists = function (candidate) {
      return state.players.some(function (p) {
        return p.id !== excludeId && p.name === candidate;
      });
    };
    if (!exists(base)) return base;
    var counter = 2;
    while (exists(base + ' ' + counter)) {
      counter++;
    }
    return base + ' ' + counter;
  }

  function isValidColorId(colorId) {
    return typeof colorId === 'string' && RABBIT_COLORS.some(function (c) { return c.id === colorId; });
  }

  function getMyColorId() {
    for (var i = 0; i < state.players.length; i++) {
      if (state.players[i].id === state.myId) {
        return state.players[i].colorId || state.myColorId;
      }
    }
    return state.myColorId || 'white';
  }

  function pickAvailableColor(preferredId) {
    var taken = new Set();
    state.players.forEach(function (p) {
      if (p.colorId) taken.add(p.colorId);
    });
    if (isValidColorId(preferredId) && !taken.has(preferredId)) return preferredId;
    for (var i = 0; i < RABBIT_COLORS.length; i++) {
      if (!taken.has(RABBIT_COLORS[i].id)) return RABBIT_COLORS[i].id;
    }
    return RABBIT_COLORS[0].id;
  }

  function isRateLimited(peerId, bucket, minIntervalMs) {
    var now = performance.now();
    var key = peerId + ':' + bucket;
    var last = state.peerRateLimits[key] || 0;
    if (now - last < minIntervalMs) return true;
    state.peerRateLimits[key] = now;
    return false;
  }

  function getOrCreateRivalVisual(rp) {
    if (!state.rivalVisuals[rp.id]) {
      state.rivalVisuals[rp.id] = {
        displayMeters: rp.meters || 0,
        digging: false,
        digStartMeters: rp.meters || 0,
        digTargetMeters: rp.meters || 0,
        digStartTime: 0,
        digDuration: 1.0,
        activeTier: TIERS[0],
        offsetX: 0,
        tunnelPoints: []
      };
    }
    return state.rivalVisuals[rp.id];
  }

  function resetAllVisuals() {
    state.rivalVisuals = {};
    state.players.forEach(function (p) {
      if (p.id !== state.myId) {
        getOrCreateRivalVisual(p);
      }
    });
  }

  function clearConnectTimeout() {
    if (state.connectTimeout) {
      clearTimeout(state.connectTimeout);
      state.connectTimeout = null;
    }
  }

  function clearGuessLock() {
    state.awaitingGuess = false;
    if (state.guessLockTimer) {
      clearTimeout(state.guessLockTimer);
      state.guessLockTimer = null;
    }
  }

  function clearMissAckTimer() {
    if (state.missAckTimer) {
      clearTimeout(state.missAckTimer);
      state.missAckTimer = null;
    }
  }

  function clearHostTimers() {
    if (state.hostRoundTimer) {
      clearTimeout(state.hostRoundTimer);
      state.hostRoundTimer = null;
    }
    if (state.hostAdvanceTimer) {
      clearTimeout(state.hostAdvanceTimer);
      state.hostAdvanceTimer = null;
    }
  }

  function broadcast(msg, excludeId) {
    if (!state.isHost) return;
    Object.keys(state.conns).forEach(function (pid) {
      if (pid === excludeId) return;
      var c = state.conns[pid];
      if (c && c.open) {
        try { c.send(msg); } catch (e) {}
      }
    });
  }

  function sendToPlayer(playerId, msg) {
    if (playerId === state.myId) {
      handleMessage(msg, state.myId);
      return;
    }
    var c = state.conns[playerId];
    if (c && c.open) {
      try { c.send(msg); } catch (e) {}
    }
  }

  function sendToHost(msg) {
    if (state.isHost) {
      handleMessage(msg, state.myId);
      return;
    }
    if (state.hostConn && state.hostConn.open) {
      try { state.hostConn.send(msg); } catch (e) {}
    }
  }

  function getPublicPlayersList() {
    return state.players.map(function (p) {
      return {
        id: p.id,
        name: p.name,
        colorId: p.colorId,
        isHost: !!p.isHost,
        meters: p.meters || 0,
        lives: typeof p.lives === 'number' ? p.lives : 3,
        eliminated: !!p.eliminated,
        completedAll: !!p.completedAll,
        disconnected: !!p.disconnected,
        digging: !!p.digging,
        doneRound: !!p.doneRound,
        bestHit: p.bestHit || null,
        lastRoundGain: p.lastRoundGain || 0,
        lastRoundTierName: p.lastRoundTierName || '',
        participatedLastRound: !!p.participatedLastRound
      };
    });
  }

  function syncLobbyState() {
    if (!state.isHost) return;
    state.inLobby = true;
    var payload = {
      type: 'lobby_state',
      roomCode: state.roomCode,
      catIdx: state.catIdx,
      players: getPublicPlayersList()
    };
    renderLobbyUI();
    broadcast(payload);
  }

  function renderLobbyUI() {
    state.inLobby = true;
    $('mpSetupView').hidden = true;
    $('mpLobbyView').hidden = false;
    $('mpRoomCodeDisplay').textContent = state.roomCode;

    var modeLabel = state.catIdx === -1
      ? 'الوضع: عشوائي (كل الفئات)'
      : ('الفئة: ' + (CATS[state.catIdx] ? CATS[state.catIdx].n : ''));
    $('mpLobbyModeBadge').textContent = modeLabel;

    if (state.isHost) {
      $('mpHostLobbyCatRow').hidden = false;
      $('mpLobbyCatSelect').value = String(state.catIdx);
      $('btnStartOnlineMatch').hidden = false;
      $('btnStartOnlineMatch').disabled = state.players.length < 1;
      $('mpGuestWaitNote').hidden = true;
    } else {
      $('mpHostLobbyCatRow').hidden = true;
      $('btnStartOnlineMatch').hidden = true;
      $('mpGuestWaitNote').hidden = false;
    }

    renderColorPicker();
    renderLobbyPlayers();
  }

  function renderColorPicker() {
    var grid = $('mpColorGrid');
    if (!grid) return;
    grid.innerHTML = '';

    var takenBy = {};
    state.players.forEach(function (p) {
      if (p.colorId) takenBy[p.colorId] = p;
    });

    var currentMyColor = getMyColorId();

    RABBIT_COLORS.forEach(function (col) {
      var owner = takenBy[col.id];
      var isMine = col.id === currentMyColor;
      var isTakenByOther = owner && owner.id !== state.myId;

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'color-choice' + (isMine ? ' selected' : '') + (isTakenByOther ? ' taken' : '');
      btn.disabled = !!isTakenByOther;

      btn.appendChild(createMiniRabbitCanvas(col.id, 2));

      var nameSpan = document.createElement('span');
      nameSpan.textContent = col.name;
      btn.appendChild(nameSpan);

      if (isTakenByOther) {
        var tag = document.createElement('span');
        tag.className = 'taken-tag';
        tag.textContent = owner.name;
        btn.appendChild(tag);
      }

      btn.addEventListener('click', function () {
        if (isTakenByOther || isMine) return;
        SoundFX.click();
        state.myColorId = col.id;
        try { localStorage.setItem('dig-rare-mp-color', col.id); } catch (e) {}
        if (state.isHost) {
          var me = state.players.find(function (p) { return p.id === state.myId; });
          if (me) me.colorId = col.id;
          syncLobbyState();
        } else {
          sendToHost({ type: 'pick_color', colorId: col.id });
        }
      });

      grid.appendChild(btn);
    });
  }

  function renderLobbyPlayers() {
    var header = $('mpPlayersHeader');
    var list = $('mpPlayersList');
    if (!header || !list) return;

    header.textContent = 'اللاعبون المتصلون (' + state.players.length + '/' + MAX_PLAYERS + '):';
    list.innerHTML = '';

    state.players.forEach(function (p) {
      var row = document.createElement('div');
      row.className = 'mp-player-item';

      var left = document.createElement('div');
      left.style.display = 'flex';
      left.style.alignItems = 'center';
      left.style.gap = '8px';
      left.appendChild(createMiniRabbitCanvas(p.colorId, 2));

      var nameSpan = document.createElement('span');
      nameSpan.textContent = p.name + (p.id === state.myId ? ' (أنت)' : '');
      left.appendChild(nameSpan);

      var right = document.createElement('span');
      right.style.fontSize = '12px';
      right.style.color = '#5c4b41';
      var cInfo = getRabbitColorInfo(p.colorId);
      right.textContent = (p.isHost ? '👑 المضيف • ' : '') + cInfo.name;

      row.appendChild(left);
      row.appendChild(right);
      list.appendChild(row);
    });
  }

  function renderMpBar() {
    var bar = $('mpBar');
    if (!bar) return;
    if (!state.active || S.screen !== 'play') {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    bar.innerHTML = '';

    var sorted = state.players.slice().sort(function (a, b) {
      return (b.meters || 0) - (a.meters || 0);
    });

    sorted.forEach(function (p) {
      var chip = document.createElement('div');
      chip.className = 'mp-chip'
        + (p.id === state.myId ? ' me' : '')
        + (p.doneRound && !p.eliminated ? ' done' : '')
        + (p.eliminated ? ' eliminated' : '');

      chip.appendChild(createMiniRabbitCanvas(p.colorId, 1));

      var statusText = p.disconnected
        ? '🔌'
        : (p.completedAll ? '🏆' : (p.eliminated ? '💀' : ('❤️'.repeat(Math.max(0, p.lives)))));

      var label = document.createElement('span');
      label.textContent = p.name + ': ' + Math.round(p.meters || 0) + 'م ' + statusText;
      chip.appendChild(label);

      bar.appendChild(chip);
    });
  }

  function renderSpectateList() {
    var list = $('spectateList');
    if (!list) return;
    list.innerHTML = '';

    var sorted = state.players.slice().sort(function (a, b) {
      return (b.meters || 0) - (a.meters || 0);
    });

    sorted.forEach(function (p) {
      var row = document.createElement('div');
      row.className = 'spectate-row';

      var left = document.createElement('div');
      left.style.display = 'flex';
      left.style.alignItems = 'center';
      left.style.gap = '7px';
      left.appendChild(createMiniRabbitCanvas(p.colorId, 2));

      var nameEl = document.createElement('span');
      nameEl.textContent = p.name + (p.id === state.myId ? ' (أنت)' : '');
      left.appendChild(nameEl);

      var right = document.createElement('span');
      var st = p.disconnected
        ? '🔌 انقطع'
        : (p.completedAll ? '🏆 ختم الفئة' : (p.eliminated ? '💀 انتهى' : ('❤️'.repeat(Math.max(0, p.lives)) + (p.digging ? ' ⛏️' : ''))));
      right.textContent = Math.round(p.meters || 0) + ' م • ' + st;

      row.appendChild(left);
      row.appendChild(right);
      list.appendChild(row);
    });
  }

  function enterSpectateMode(completedAll) {
    if (S.screen !== 'play' || S.mode !== 'online') return;
    if (S.phase === 'round_summary') return;
    S.phase = 'spectate';
    hideRoundSummaryCard();
    $('qCard').hidden = true;
    $('digBanner').hidden = true;
    $('spectateCard').hidden = false;

    $('spectateTitle').textContent = completedAll
      ? '🏆 ختمت الفئة بالكامل!'
      : '💀 خلصت أرواحك!';
    $('spectateTitle').style.color = completedAll ? 'var(--good)' : 'var(--bad)';
    $('spectateMyScore').textContent = 'عمقك النهائي: ' + S.totalMeters + ' م • بانتظار انتهاء بقية اللاعبين...';
    renderSpectateList();
  }

  /* عرض بطاقة الترتيب الصغيرة أسفل الشاشة بعد انتهاء الجولة */
  function renderRoundSummaryCard(roundNum, willFinish) {
    var card = ensureRoundSummaryUI();
    if (!card) return;

    clearTimers();
    clearGuessLock();
    clearMissAckTimer();

    /* تثبيت الأرنب المحلي عند هدفه النهائي إن بقي جزء بسيط من الأنيميشن */
    if (S.digging) {
      S.digging = false;
      S.rabbitMeters = S.digTargetMeters;
      S.rabbitOffsetX = 0;
      S.shakePower = 0;
    }

    S.phase = 'round_summary';
    $('qCard').hidden = true;
    $('spectateCard').hidden = true;
    $('digBanner').hidden = true;
    card.hidden = false;

    var aliveCount = state.players.filter(function (p) {
      return !p.eliminated && !p.disconnected;
    }).length;

    $('rsTitle').textContent = '📊 ترتيب اللاعبين بعد الجولة ' + roundNum;
    $('rsAlivePill').textContent = 'المتبقون: ' + aliveCount + '/' + state.players.length;

    var listEl = $('rsList');
    listEl.innerHTML = '';

    var ranked = state.players.slice().sort(function (a, b) {
      if ((b.meters || 0) !== (a.meters || 0)) return (b.meters || 0) - (a.meters || 0);
      var aBest = a.bestHit ? a.bestHit.m : 0;
      var bBest = b.bestHit ? b.bestHit.m : 0;
      return bBest - aBest;
    });

    ranked.forEach(function (p, idx) {
      var row = document.createElement('div');
      row.className = 'rs-row'
        + (idx === 0 ? ' first' : '')
        + (p.id === state.myId ? ' me' : '')
        + (p.eliminated || p.disconnected ? ' eliminated' : '');

      var left = document.createElement('div');
      left.className = 'rs-left';

      var rankBadge = document.createElement('span');
      rankBadge.className = 'rs-rank';
      rankBadge.textContent = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : '#' + (idx + 1)));
      left.appendChild(rankBadge);

      left.appendChild(createMiniRabbitCanvas(p.colorId, 2));

      var info = document.createElement('div');
      info.className = 'rs-info';

      var nameEl = document.createElement('div');
      nameEl.className = 'rs-name';
      nameEl.textContent = p.name + (p.id === state.myId ? ' (أنت)' : '');
      info.appendChild(nameEl);

      var subEl = document.createElement('div');
      subEl.className = 'rs-sub';
      if (p.disconnected) {
        subEl.classList.add('miss');
        subEl.textContent = '🔌 انقطع اتصاله';
      } else if (p.lastRoundGain > 0) {
        subEl.classList.add('gain');
        var tierLabel = p.lastRoundTierName ? (' (' + p.lastRoundTierName + ')') : '';
        var doneCatNote = p.completedAll ? ' • 🏆 ختم الفئة' : (' • ' + '❤️'.repeat(Math.max(0, p.lives)));
        subEl.textContent = '⛏️ حفر +' + p.lastRoundGain + ' م' + tierLabel + doneCatNote;
      } else if (p.completedAll) {
        subEl.classList.add('gain');
        subEl.textContent = '🏆 ختم جميع إجابات الفئة';
      } else if (p.eliminated) {
        subEl.classList.add('miss');
        subEl.textContent = p.participatedLastRound ? '💀 خسر آخر روح في هذه الجولة' : '💀 خارج السباق';
      } else {
        subEl.classList.add('miss');
        subEl.textContent = '❌ لم يضف أمتاراً • ' + '❤️'.repeat(Math.max(0, p.lives));
      }
      info.appendChild(subEl);

      left.appendChild(info);

      var metersEl = document.createElement('div');
      metersEl.className = 'rs-meters';
      metersEl.textContent = Math.round(p.meters || 0) + ' م';

      row.appendChild(left);
      row.appendChild(metersEl);
      listEl.appendChild(row);
    });

    var nextBtn = $('btnNextOnlineRound');
    var waitNote = $('rsGuestWaitNote');

    if (state.isHost) {
      nextBtn.hidden = false;
      nextBtn.disabled = false;
      nextBtn.textContent = willFinish ? 'عرض النتيجة النهائية 🏆' : 'الجولة التالية 🚀';
      waitNote.hidden = true;
    } else {
      nextBtn.hidden = true;
      waitNote.textContent = willFinish
        ? '⏳ بانتظار المضيف لعرض النتيجة النهائية...'
        : '⏳ بانتظار المضيف لبدء الجولة التالية...';
      waitNote.hidden = false;
    }
  }

  /* ================= منطق إدارة المباراة عند المضيف ================= */
  function hostCountRemaining(playerId, cat) {
    var pData = state.hostPlayerData[playerId];
    if (!pData || !cat) return cat ? cat.totalCount : 0;
    var rem = 0;
    for (var i = 0; i < cat.allEntries.length; i++) {
      if (!pData.used.has(cat.n + '|' + cat.allEntries[i].name)) rem++;
    }
    return rem;
  }

  function hostCanContinueMatch() {
    var activePlayers = state.players.filter(function (p) { return !p.eliminated && !p.disconnected; });
    if (!activePlayers.length) return false;

    if (state.catIdx !== -1) {
      var fixedCat = CATS[state.catIdx];
      if (!fixedCat) return false;
      return activePlayers.some(function (p) {
        return hostCountRemaining(p.id, fixedCat) > 0;
      });
    }

    for (var ci = 0; ci < CATS.length; ci++) {
      var c = CATS[ci];
      var hasAny = activePlayers.some(function (ap) {
        return hostCountRemaining(ap.id, c) > 0;
      });
      if (hasAny) return true;
    }
    return false;
  }

  function hostPickCategory() {
    if (state.catIdx !== -1) {
      var fixedCat = CATS[state.catIdx];
      if (!fixedCat) return -1;
      var anyCanPlay = state.players.some(function (p) {
        return !p.eliminated && !p.disconnected && hostCountRemaining(p.id, fixedCat) > 0;
      });
      return anyCanPlay ? state.catIdx : -1;
    }

    var activePlayers = state.players.filter(function (p) { return !p.eliminated && !p.disconnected; });
    if (!activePlayers.length) return -1;

    for (var attempt = 0; attempt < CATS.length + 2; attempt++) {
      if (!state.hostDeck.length) {
        var avail = [];
        for (var ci = 0; ci < CATS.length; ci++) {
          var c = CATS[ci];
          var hasAnswers = activePlayers.some(function (ap) {
            return hostCountRemaining(ap.id, c) > 0;
          });
          if (hasAnswers) avail.push(ci);
        }
        if (!avail.length) return -1;
        state.hostDeck = shuffle(avail);
        if (state.hostDeck.length > 1 && state.hostDeck[state.hostDeck.length - 1] === state.hostCatIdx) {
          var tmp = state.hostDeck[0];
          state.hostDeck[0] = state.hostDeck[state.hostDeck.length - 1];
          state.hostDeck[state.hostDeck.length - 1] = tmp;
        }
      }
      var picked = state.hostDeck.pop();
      var ok = activePlayers.some(function (ap) {
        return hostCountRemaining(ap.id, CATS[picked]) > 0;
      });
      if (ok) return picked;
    }
    return -1;
  }

  function hostStartMatch() {
    if (!state.isHost || !state.active) return;
    if (!CATS || !CATS.length) {
      setLobbyNotice('ملف البيانات غير محمّل.', true);
      return;
    }
    clearHostTimers();
    SoundFX.click();

    state.inLobby = false;
    state.hostInRoundSummary = false;
    state.hostSummaryWillFinish = false;

    /* إزالة اللاعبين المنقطعين قبل بدء المباراة الجديدة */
    state.players = state.players.filter(function (p) { return !p.disconnected; });
    state.hostPlayerData = {};
    state.hostDeck = [];
    state.hostRound = 0;
    state.hostCatIdx = -1;

    state.players.forEach(function (p) {
      p.meters = 0;
      p.lives = 3;
      p.eliminated = false;
      p.completedAll = false;
      p.disconnected = false;
      p.digging = false;
      p.doneRound = false;
      p.bestHit = null;
      p.lastRoundGain = 0;
      p.lastRoundTierName = '';
      p.participatedLastRound = false;
      state.hostPlayerData[p.id] = { used: new Set() };
    });

    hostStartNextRound();
  }

  function hostStartNextRound() {
    if (!state.isHost) return;
    clearHostTimers();
    state.hostInRoundSummary = false;

    var activePlayers = state.players.filter(function (p) { return !p.eliminated && !p.disconnected; });
    if (activePlayers.length === 0) {
      hostFinishMatch(false);
      return;
    }

    var nextCatIdx = hostPickCategory();
    if (nextCatIdx === -1) {
      hostFinishMatch(true);
      return;
    }

    state.hostRound++;
    state.hostCatIdx = nextCatIdx;
    var cat = CATS[nextCatIdx];
    var qLen = Math.max(13, 20 - (state.hostRound - 1));

    var remMap = {};
    state.players.forEach(function (p) {
      p.digging = false;
      p.lastRoundGain = 0;
      p.lastRoundTierName = '';
      if (p.eliminated || p.disconnected) {
        p.doneRound = true;
        p.participatedLastRound = false;
        remMap[p.id] = 0;
      } else {
        var rem = hostCountRemaining(p.id, cat);
        remMap[p.id] = rem;
        if (rem <= 0) {
          p.eliminated = true;
          p.completedAll = true;
          p.doneRound = true;
          p.participatedLastRound = false;
        } else {
          p.doneRound = false;
          p.participatedLastRound = true;
        }
      }
    });

    var stillActive = state.players.filter(function (p) { return !p.eliminated && !p.disconnected; });
    if (stillActive.length === 0) {
      hostFinishMatch(true);
      return;
    }

    var msg = {
      type: state.hostRound === 1 ? 'match_start' : 'next_round',
      catIdx: nextCatIdx,
      round: state.hostRound,
      qLen: qLen,
      players: getPublicPlayersList(),
      remMap: remMap
    };

    handleMessage(msg, state.myId);
    broadcast(msg);

    /* مؤقت أمان على المضيف لإنهاء الجولة إذا تأخر اتصال أحد اللاعبين */
    state.hostRoundTimer = setTimeout(function () {
      if (!state.isHost || !state.active) return;
      var anyForced = false;
      state.players.forEach(function (p) {
        if (!p.eliminated && !p.disconnected && !p.doneRound) {
          anyForced = true;
          hostProcessMiss(p.id, 'timeout');
        }
      });
      if (!anyForced) hostCheckRoundAdvance();
    }, (qLen + 3) * 1000);
  }

  function hostProcessGuess(playerId, raw) {
    if (typeof raw !== 'string') return;
    var trimmed = raw.trim();
    if (!trimmed) return;
    if (trimmed.length > 120) {
      sendToPlayer(playerId, {
        type: 'guess_result',
        evalRes: { status: 'invalid', message: 'الإجابة طويلة جداً، اكتب اسماً مختصراً.' }
      });
      return;
    }

    var player = state.players.find(function (p) { return p.id === playerId; });
    var pData = state.hostPlayerData[playerId];
    var cat = CATS[state.hostCatIdx];
    if (!player || !pData || !cat || player.eliminated || player.doneRound) return;

    var isRantisi = norm(trimmed) === norm('رنتيسي');
    var evalRes = isRantisi
      ? { status: 'match', hit: { ti: 6, name: 'رنتيسي', corrected: false, suggestion: null } }
      : evaluateAnswer(cat, trimmed, pData.used);

    if (evalRes.status === 'match') {
      var hit = evalRes.hit;
      if (!isRantisi && pData.used.has(cat.n + '|' + hit.name)) {
        sendToPlayer(playerId, {
          type: 'guess_result',
          evalRes: {
            status: 'miss',
            message: 'ذكرت "' + hit.name + '" سابقاً، جرّب غيرها!'
          }
        });
        return;
      }

      if (!isRantisi) {
        pData.used.add(cat.n + '|' + hit.name);
      }

      if (state.catIdx !== -1 && hostCountRemaining(playerId, cat) <= 0) {
        player.completedAll = true;
      }

      var tier = TIERS[hit.ti];
      var startMeters = player.meters || 0;
      player.meters = startMeters + tier.m;
      player.digging = true;
      player.doneRound = true;
      player.lastRoundGain = tier.m;
      player.lastRoundTierName = tier.n;

      if (!player.bestHit || tier.m > player.bestHit.m) {
        player.bestHit = { name: hit.name, m: tier.m, ti: tier.id };
      }

      sendToPlayer(playerId, {
        type: 'guess_result',
        evalRes: {
          status: 'match',
          hit: hit,
          totalMeters: player.meters
        }
      });

      var digMsg = {
        type: 'player_dig',
        playerId: player.id,
        tierId: tier.id,
        startMeters: startMeters,
        targetMeters: player.meters,
        duration: tier.dur,
        players: getPublicPlayersList()
      };
      if (playerId !== state.myId) {
        handleMessage(digMsg, state.myId);
      }
      broadcast(digMsg, playerId);

      hostCheckRoundAdvance();
    } else {
      sendToPlayer(playerId, {
        type: 'guess_result',
        evalRes: evalRes
      });
    }
  }

  function hostProcessMiss(playerId, reason) {
    var safeReason = reason === 'skip' ? 'skip' : 'timeout';
    var player = state.players.find(function (p) { return p.id === playerId; });
    var pData = state.hostPlayerData[playerId];
    var cat = CATS[state.hostCatIdx];
    if (!player || player.eliminated || player.doneRound) return;

    player.doneRound = true;
    player.digging = false;
    player.lastRoundGain = 0;
    player.lastRoundTierName = '';

    var completedAll = false;
    if (state.catIdx !== -1 && cat && hostCountRemaining(playerId, cat) <= 0) {
      completedAll = true;
      player.completedAll = true;
      player.eliminated = true;
    } else {
      player.lives = Math.max(0, (player.lives || 0) - 1);
      if (player.lives <= 0) {
        player.eliminated = true;
      }
    }

    var rareHint = null;
    if (!completedAll && state.catIdx === -1 && cat && pData) {
      var unusedRare = cat.allEntries.filter(function (e) {
        return !pData.used.has(cat.n + '|' + e.name);
      }).sort(function (a, b) { return b.ti - a.ti; });
      rareHint = unusedRare.length
        ? unusedRare[0].name
        : cat.names[cat.maxT][0];
    }

    sendToPlayer(playerId, {
      type: 'miss_result',
      reason: safeReason,
      newLives: player.lives,
      rareHint: rareHint,
      completedAll: completedAll
    });

    var syncMsg = {
      type: 'state_sync',
      players: getPublicPlayersList()
    };
    handleMessage(syncMsg, state.myId);
    broadcast(syncMsg);

    hostCheckRoundAdvance();
  }

  function hostShowRoundSummary() {
    if (!state.isHost || !state.active) return;
    clearHostTimers();

    state.players.forEach(function (p) {
      p.digging = false;
    });

    var canContinue = hostCanContinueMatch();
    state.hostInRoundSummary = true;
    state.hostSummaryWillFinish = !canContinue;

    var summaryMsg = {
      type: 'round_summary',
      round: state.hostRound,
      willFinish: !canContinue,
      players: getPublicPlayersList()
    };
    handleMessage(summaryMsg, state.myId);
    broadcast(summaryMsg);
  }

  function hostAdvanceFromSummary() {
    if (!state.isHost || !state.active || !state.hostInRoundSummary) return;
    var wasFinish = state.hostSummaryWillFinish;
    state.hostInRoundSummary = false;
    SoundFX.click();

    var btn = $('btnNextOnlineRound');
    if (btn) btn.disabled = true;

    var active = state.players.filter(function (p) { return !p.eliminated && !p.disconnected; });
    if (active.length === 0) {
      hostFinishMatch(false);
      return;
    }
    if (wasFinish) {
      hostFinishMatch(true);
      return;
    }

    hostStartNextRound();
  }

  function hostCheckRoundAdvance() {
    if (!state.isHost) return;
    var active = state.players.filter(function (p) { return !p.eliminated && !p.disconnected; });
    if (active.length === 0) {
      clearHostTimers();
      state.hostAdvanceTimer = setTimeout(function () {
        hostShowRoundSummary();
      }, 1500);
      return;
    }

    var allDone = active.every(function (p) { return p.doneRound; });
    if (!allDone) return;

    clearHostTimers();
    var maxDigMs = 1100;
    state.players.forEach(function (p) {
      if (p.digging) {
        var rv = state.rivalVisuals[p.id];
        if (rv && rv.digging) {
          var remMs = Math.max(0, (rv.digDuration * 1000) - (performance.now() - rv.digStartTime));
          if (remMs + 600 > maxDigMs) maxDigMs = remMs + 600;
        } else if (p.id === state.myId && S.digging) {
          var myRemMs = Math.max(0, (S.digDuration * 1000) - (performance.now() - S.digStartTime));
          if (myRemMs + 600 > maxDigMs) maxDigMs = myRemMs + 600;
        }
      }
    });

    state.hostAdvanceTimer = setTimeout(function () {
      hostShowRoundSummary();
    }, maxDigMs);
  }

  function hostFinishMatch(completedAll) {
    if (!state.isHost) return;
    clearHostTimers();
    state.hostInRoundSummary = false;
    var endMsg = {
      type: 'match_end',
      completedAll: !!completedAll,
      players: getPublicPlayersList()
    };
    handleMessage(endMsg, state.myId);
    broadcast(endMsg);
  }

  function hostReturnToLobby() {
    if (!state.isHost || !state.active) return;
    clearHostTimers();
    clearTimers();
    state.hostInRoundSummary = false;
    state.inLobby = true;
    state.players = state.players.filter(function (p) { return !p.disconnected; });
    state.players.forEach(function (p) {
      p.meters = 0;
      p.lives = 3;
      p.eliminated = false;
      p.completedAll = false;
      p.digging = false;
      p.doneRound = false;
      p.bestHit = null;
      p.lastRoundGain = 0;
      p.lastRoundTierName = '';
      p.participatedLastRound = false;
    });

    var msg = {
      type: 'return_to_lobby',
      roomCode: state.roomCode,
      catIdx: state.catIdx,
      players: getPublicPlayersList()
    };
    handleMessage(msg, state.myId);
    broadcast(msg);
  }

  /* ================= معالجة الرسائل الواردة (للمضيف والضيوف) ================= */
  function handleMessage(msg, senderId) {
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

    /* رسائل موجهة للمضيف من الضيوف */
    if (state.isHost && senderId && senderId !== state.myId) {
      if (msg.type === 'join') {
        if (!state.inLobby || S.screen !== 'menu') {
          sendToPlayer(senderId, { type: 'join_rejected', reason: 'المباراة جارية حالياً في هذه الغرفة.' });
          return;
        }
        var existingIdx = state.players.findIndex(function (p) { return p.id === senderId; });
        if (existingIdx === -1 && state.players.length >= MAX_PLAYERS) {
          sendToPlayer(senderId, { type: 'join_rejected', reason: 'الغرفة ممتلئة (الحد الأقصى 8 لاعبين).' });
          return;
        }
        var cleanName = getUniquePlayerName(msg.name, senderId);
        var assignedColor = pickAvailableColor(msg.colorId);
        var pObj = {
          id: senderId,
          name: cleanName,
          colorId: assignedColor,
          isHost: false,
          meters: 0,
          lives: 3,
          eliminated: false,
          completedAll: false,
          disconnected: false,
          digging: false,
          doneRound: false,
          bestHit: null,
          lastRoundGain: 0,
          lastRoundTierName: '',
          participatedLastRound: false
        };
        if (existingIdx >= 0) state.players[existingIdx] = pObj;
        else state.players.push(pObj);

        SoundFX.click();
        syncLobbyState();
        return;
      }

      if (msg.type === 'pick_color') {
        if (!state.inLobby) return;
        if (isRateLimited(senderId, 'color', 150)) return;
        if (!isValidColorId(msg.colorId)) return;
        var isTaken = state.players.some(function (p) {
          return p.id !== senderId && p.colorId === msg.colorId;
        });
        if (!isTaken) {
          var targetP = state.players.find(function (p) { return p.id === senderId; });
          if (targetP) {
            targetP.colorId = msg.colorId;
            syncLobbyState();
          }
        }
        return;
      }

      if (msg.type === 'guess') {
        if (state.hostInRoundSummary) return;
        if (isRateLimited(senderId, 'guess', 220)) return;
        hostProcessGuess(senderId, msg.raw);
        return;
      }

      if (msg.type === 'miss') {
        if (state.hostInRoundSummary) return;
        hostProcessMiss(senderId, msg.reason);
        return;
      }
    }

    /* رسائل عامة لكل اللاعبين */
    switch (msg.type) {
      case 'join_rejected':
        setStatusMsg(msg.reason || 'تعذر الانضمام للغرفة.', true);
        leaveRoom(true);
        $('onlineModal').hidden = false;
        $('mpSetupView').hidden = false;
        $('mpLobbyView').hidden = true;
        break;

      case 'lobby_state':
        state.inLobby = true;
        state.roomCode = msg.roomCode;
        state.catIdx = msg.catIdx;
        state.players = msg.players || [];
        var meLobby = state.players.find(function (p) { return p.id === state.myId; });
        if (meLobby) state.myColorId = meLobby.colorId;
        renderLobbyUI();
        break;

      case 'return_to_lobby':
        clearTimers();
        clearGuessLock();
        clearMissAckTimer();
        hideRoundSummaryCard();
        state.inLobby = true;
        state.missHandledForRound = false;
        state.roomCode = msg.roomCode;
        state.catIdx = msg.catIdx;
        state.players = msg.players || [];
        resetAllVisuals();
        document.body.classList.remove('mp-active');
        S.screen = 'menu';
        S.phase = 'idle';
        S.digging = false;
        S.rabbitMeters = 0;
        S.rabbitOffsetX = 0;
        S.camY = 0;
        S.tunnelPoints = [];
        particles = [];
        shockwaves = [];
        $('qCard').hidden = true;
        $('spectateCard').hidden = true;
        $('digBanner').hidden = true;
        $('endModal').hidden = true;
        $('mpBar').hidden = true;
        $('onlineModal').hidden = false;
        renderLobbyUI();
        break;

      case 'match_start':
        clearTimers();
        clearGuessLock();
        clearMissAckTimer();
        hideRoundSummaryCard();
        state.inLobby = false;
        state.missHandledForRound = false;
        state.players = msg.players || [];
        resetAllVisuals();
        document.body.classList.add('mp-active');

        S.mode = 'online';
        S.screen = 'play';
        S.pausedAt = 0;
        S.round = 0;
        S.totalMeters = 0;
        S.lives = 3;
        S.used = new Set();
        S.history = [];
        S.rabbitMeters = 0;
        S.rabbitOffsetX = 0;
        S.camY = 0;
        S.digging = false;
        S.tunnelPoints = [];
        particles = [];
        shockwaves = [];

        $('menuModal').hidden = true;
        $('catsModal').hidden = true;
        $('onlineModal').hidden = true;
        $('confirmExitModal').hidden = true;
        $('endModal').hidden = true;
        $('spectateCard').hidden = true;
        $('digBanner').hidden = true;

        var meStart = state.players.find(function (p) { return p.id === state.myId; });
        var catStart = CATS[msg.catIdx];
        var remStart = (msg.remMap && typeof msg.remMap[state.myId] === 'number')
          ? msg.remMap[state.myId]
          : (catStart ? catStart.totalCount : 0);

        applyOnlineRoundData({
          catIdx: msg.catIdx,
          round: msg.round,
          qLen: msg.qLen,
          lives: meStart ? meStart.lives : 3,
          meters: meStart ? meStart.meters : 0,
          remInCat: remStart
        });
        renderMpBar();
        break;

      case 'next_round':
        hideRoundSummaryCard();
        state.missHandledForRound = false;
        state.players = msg.players || [];
        renderMpBar();

        var meNext = state.players.find(function (p) { return p.id === state.myId; });
        if (!meNext || meNext.eliminated) {
          S.phase = 'idle';
          enterSpectateMode(!!(meNext && meNext.completedAll));
          break;
        }

        $('spectateCard').hidden = true;
        var catNext = CATS[msg.catIdx];
        var remNext = (msg.remMap && typeof msg.remMap[state.myId] === 'number')
          ? msg.remMap[state.myId]
          : (catNext ? catNext.totalCount : 0);

        applyOnlineRoundData({
          catIdx: msg.catIdx,
          round: msg.round,
          qLen: msg.qLen,
          lives: meNext.lives,
          meters: meNext.meters,
          remInCat: remNext
        });
        break;

      case 'round_summary':
        state.players = msg.players || [];
        renderMpBar();
        renderRoundSummaryCard(msg.round || S.round, !!msg.willFinish);
        break;

      case 'guess_result':
        if (S.phase === 'round_summary') break;
        applyGuessOutcome(msg.evalRes);
        break;

      case 'miss_result':
        if (S.phase === 'round_summary' || state.missHandledForRound) break;
        state.missHandledForRound = true;
        applyMissOutcome(msg.reason, msg.newLives, msg.rareHint, msg.completedAll);
        break;

      case 'player_dig':
        if (msg.players) state.players = msg.players;
        if (msg.playerId !== state.myId) {
          var rpDig = state.players.find(function (p) { return p.id === msg.playerId; });
          if (rpDig) {
            var rvDig = getOrCreateRivalVisual(rpDig);
            rvDig.digging = true;
            rvDig.digStartMeters = msg.startMeters;
            rvDig.digTargetMeters = msg.targetMeters;
            rvDig.digStartTime = performance.now();
            rvDig.digDuration = msg.duration || 1.0;
            rvDig.activeTier = TIERS[msg.tierId] || TIERS[0];
          }
        }
        renderMpBar();
        if (S.phase === 'spectate') renderSpectateList();
        break;

      case 'state_sync':
        state.players = msg.players || [];
        renderMpBar();
        if (S.phase === 'spectate') renderSpectateList();
        break;

      case 'match_end':
        hideRoundSummaryCard();
        state.players = msg.players || [];
        var meEnd = state.players.find(function (p) { return p.id === state.myId; });
        if (meEnd) {
          S.totalMeters = meEnd.meters || S.totalMeters;
          S.lives = meEnd.lives || 0;
        }
        document.body.classList.remove('mp-active');
        $('mpBar').hidden = true;
        endGame(!!msg.completedAll);
        break;
    }
  }

  /* ================= واجهات التفاعل للعميل ================= */
  function submitGuess(raw) {
    if (!state.active || state.awaitingGuess || S.phase === 'round_summary') return;
    state.awaitingGuess = true;
    $('goBtn').disabled = true;
    $('goBtn').textContent = '...';

    state.guessLockTimer = setTimeout(function () {
      if (state.awaitingGuess) {
        clearGuessLock();
        if (S.phase === 'ask') {
          $('goBtn').disabled = false;
          $('goBtn').textContent = 'احفر';
        }
      }
    }, 4500);

    sendToHost({ type: 'guess', raw: raw });
  }

  function submitMiss(reason) {
    if (!state.active || S.phase === 'round_summary' || state.missHandledForRound) return;
    clearMissAckTimer();
    state.missAckTimer = setTimeout(function () {
      if (S.mode === 'online' && S.phase === 'miss' && !state.missHandledForRound) {
        state.missHandledForRound = true;
        applyMissOutcome(reason, Math.max(0, S.lives - 1), null, false);
      }
    }, 4000);
    sendToHost({ type: 'miss', reason: reason });
  }

  function createRoom(attempt) {
    var tries = attempt || 1;
    if (typeof Peer === 'undefined') {
      setStatusMsg('مكتبة الاتصال غير محملة، تأكد من اتصالك بالإنترنت.', true);
      return;
    }

    clearConnectTimeout();
    if (state.peer) {
      try { state.peer.destroy(); } catch (e) {}
      state.peer = null;
    }

    var nameVal = sanitizePlayerName($('mpNameInput').value);
    state.myName = nameVal;
    try { localStorage.setItem('dig-rare-mp-name', nameVal); } catch (e) {}

    var parsedCat = parseInt($('mpCatSelect').value, 10);
    state.catIdx = (!isNaN(parsedCat) && parsedCat >= -1 && parsedCat < CATS.length) ? parsedCat : -1;

    var code = String(Math.floor(1000 + Math.random() * 9000));
    setStatusMsg('جاري إنشاء الغرفة...', false);
    $('btnCreateRoom').disabled = true;
    $('btnJoinRoom').disabled = true;

    var peer = new Peer(PEER_PREFIX + code);
    state.peer = peer;

    state.connectTimeout = setTimeout(function () {
      if (!state.active && state.peer === peer) {
        var wasVisible = !$('onlineModal').hidden;
        leaveRoom(true);
        if (wasVisible) {
          setStatusMsg('تعذر الاتصال بخادم الغرف، حاول مجدداً.', true);
          $('onlineModal').hidden = false;
        }
      }
    }, 8000);

    peer.on('open', function (id) {
      if (state.peer !== peer) return;
      clearConnectTimeout();
      $('btnCreateRoom').disabled = false;
      $('btnJoinRoom').disabled = false;
      setStatusMsg('', false);

      state.active = true;
      state.isHost = true;
      state.inLobby = true;
      state.roomCode = code;
      state.myId = id;
      state.conns = {};
      state.peerRateLimits = {};
      state.players = [{
        id: id,
        name: state.myName,
        colorId: isValidColorId(state.myColorId) ? state.myColorId : 'white',
        isHost: true,
        meters: 0,
        lives: 3,
        eliminated: false,
        completedAll: false,
        disconnected: false,
        digging: false,
        doneRound: false,
        bestHit: null,
        lastRoundGain: 0,
        lastRoundTierName: '',
        participatedLastRound: false
      }];

      SoundFX.click();
      syncLobbyState();
    });

    peer.on('connection', function (conn) {
      conn.on('data', function (data) {
        handleMessage(data, conn.peer);
      });
      conn.on('open', function () {
        state.conns[conn.peer] = conn;
      });
      conn.on('close', function () {
        delete state.conns[conn.peer];
        var pIdx = state.players.findIndex(function (p) { return p.id === conn.peer; });
        if (pIdx === -1) return;

        if (S.screen === 'play') {
          state.players[pIdx].disconnected = true;
          state.players[pIdx].eliminated = true;
          state.players[pIdx].doneRound = true;
          state.players[pIdx].digging = false;

          if (state.hostInRoundSummary) {
            var canStillPlay = hostCanContinueMatch();
            state.hostSummaryWillFinish = !canStillPlay;
            var updSummary = {
              type: 'round_summary',
              round: state.hostRound,
              willFinish: !canStillPlay,
              players: getPublicPlayersList()
            };
            handleMessage(updSummary, state.myId);
            broadcast(updSummary);
          } else {
            var syncMsg = { type: 'state_sync', players: getPublicPlayersList() };
            handleMessage(syncMsg, state.myId);
            broadcast(syncMsg);
            hostCheckRoundAdvance();
          }
        } else {
          state.players.splice(pIdx, 1);
          syncLobbyState();
        }
      });
    });

    peer.on('error', function (err) {
      if (state.peer !== peer) return;
      clearConnectTimeout();
      $('btnCreateRoom').disabled = false;
      $('btnJoinRoom').disabled = false;
      if (err && err.type === 'unavailable-id' && tries < 5) {
        try { peer.destroy(); } catch (e) {}
        state.peer = null;
        createRoom(tries + 1);
        return;
      }
      setStatusMsg('تعذر إنشاء الغرفة، حاول مجدداً.', true);
    });
  }

  function joinRoom() {
    if (typeof Peer === 'undefined') {
      setStatusMsg('مكتبة الاتصال غير محملة، تأكد من اتصالك بالإنترنت.', true);
      return;
    }

    clearConnectTimeout();
    if (state.peer) {
      try { state.peer.destroy(); } catch (e) {}
      state.peer = null;
    }

    var nameVal = sanitizePlayerName($('mpNameInput').value);
    state.myName = nameVal;
    try { localStorage.setItem('dig-rare-mp-name', nameVal); } catch (e) {}

    var code = ($('mpJoinCode').value || '').replace(/\D/g, '').slice(0, 4);
    if (code.length !== 4) {
      setStatusMsg('اكتب كود الغرفة المكون من 4 أرقام.', true);
      return;
    }

    setStatusMsg('جاري الاتصال بالغرفة ' + code + '...', false);
    $('btnCreateRoom').disabled = true;
    $('btnJoinRoom').disabled = true;

    var peer = new Peer();
    state.peer = peer;

    state.connectTimeout = setTimeout(function () {
      if (!state.active && state.peer === peer) {
        var wasVisible = !$('onlineModal').hidden;
        leaveRoom(true);
        if (wasVisible) {
          setStatusMsg('لم يتم العثور على غرفة بهذا الكود.', true);
          $('onlineModal').hidden = false;
        }
      }
    }, 8000);

    peer.on('open', function (id) {
      if (state.peer !== peer) return;
      state.myId = id;
      state.isHost = false;
      state.roomCode = code;

      var conn = peer.connect(PEER_PREFIX + code, { reliable: true });
      state.hostConn = conn;

      conn.on('open', function () {
        if (state.peer !== peer) return;
        clearConnectTimeout();
        $('btnCreateRoom').disabled = false;
        $('btnJoinRoom').disabled = false;
        setStatusMsg('', false);
        state.active = true;
        conn.send({
          type: 'join',
          name: state.myName,
          colorId: state.myColorId
        });
      });

      conn.on('data', function (data) {
        handleMessage(data, conn.peer);
      });

      conn.on('close', function () {
        clearConnectTimeout();
        if (state.active) {
          alert('انقطع الاتصال بصاحب الغرفة.');
          goToMenu();
        }
      });

      conn.on('error', function () {
        if (state.peer !== peer) return;
        clearConnectTimeout();
        var wasVisible = !$('onlineModal').hidden;
        leaveRoom(true);
        if (wasVisible) {
          setStatusMsg('فشل الاتصال بالغرفة.', true);
          $('onlineModal').hidden = false;
        }
      });
    });

    peer.on('error', function () {
      if (state.peer !== peer) return;
      clearConnectTimeout();
      var wasVisible = !$('onlineModal').hidden;
      leaveRoom(true);
      if (wasVisible) {
        setStatusMsg('تعذر الاتصال بالشبكة، تحقق من الإنترنت.', true);
        $('onlineModal').hidden = false;
      }
    });
  }

  function leaveRoom(silent) {
    clearConnectTimeout();
    clearHostTimers();
    clearGuessLock();
    clearMissAckTimer();
    hideRoundSummaryCard();

    if ($('btnCreateRoom')) $('btnCreateRoom').disabled = false;
    if ($('btnJoinRoom')) $('btnJoinRoom').disabled = false;

    if (state.hostConn) {
      try { state.hostConn.close(); } catch (e) {}
      state.hostConn = null;
    }
    Object.keys(state.conns).forEach(function (pid) {
      try { state.conns[pid].close(); } catch (e) {}
    });
    state.conns = {};

    if (state.peer) {
      try { state.peer.destroy(); } catch (e) {}
      state.peer = null;
    }

    state.active = false;
    state.isHost = false;
    state.inLobby = false;
    state.hostInRoundSummary = false;
    state.missHandledForRound = false;
    state.roomCode = '';
    state.players = [];
    state.rivalVisuals = {};
    state.hostPlayerData = {};
    state.peerRateLimits = {};

    document.body.classList.remove('mp-active');
    if ($('mpBar')) $('mpBar').hidden = true;
    if ($('spectateCard')) $('spectateCard').hidden = true;

    if (!silent) {
      $('mpLobbyView').hidden = true;
      $('mpSetupView').hidden = false;
      setStatusMsg('', false);
    }
  }

  window.addEventListener('beforeunload', function () {
    if (state.active) {
      leaveRoom(true);
    }
  });

  /* ================= ربط أزرار واجهة الأونلاين ================= */
  $('btnOpenOnline').addEventListener('click', function () {
    SoundFX.click();
    if (state.active || state.peer) leaveRoom(true);
    setStatusMsg('', false);
    $('mpLobbyView').hidden = true;
    $('mpSetupView').hidden = false;
    $('menuModal').hidden = true;
    $('onlineModal').hidden = false;
  });

  $('btnOnlineBack').addEventListener('click', function () {
    SoundFX.click();
    if (state.peer && !state.active) {
      leaveRoom(true);
    }
    $('onlineModal').hidden = true;
    $('menuModal').hidden = false;
  });

  $('btnCreateRoom').addEventListener('click', function () {
    createRoom(1);
  });

  $('btnJoinRoom').addEventListener('click', function () {
    joinRoom();
  });

  $('mpJoinCode').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      joinRoom();
    }
  });

  $('mpLobbyCatSelect').addEventListener('change', function (e) {
    if (!state.isHost) return;
    var parsed = parseInt(e.target.value, 10);
    state.catIdx = (!isNaN(parsed) && parsed >= -1 && parsed < CATS.length) ? parsed : -1;
    syncLobbyState();
  });

  function fallbackCopyText(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }

  $('btnCopyCode').addEventListener('click', function () {
    SoundFX.click();
    var code = state.roomCode;
    if (!code) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(function () {
        setLobbyNotice('تم نسخ كود الغرفة: ' + code, false);
      }).catch(function () {
        var copied = fallbackCopyText(code);
        setLobbyNotice(copied ? ('تم نسخ كود الغرفة: ' + code) : ('كود الغرفة: ' + code), false);
      });
    } else {
      var copied = fallbackCopyText(code);
      setLobbyNotice(copied ? ('تم نسخ كود الغرفة: ' + code) : ('كود الغرفة: ' + code), false);
    }
  });

  $('btnStartOnlineMatch').addEventListener('click', function () {
    hostStartMatch();
  });

  $('btnLeaveRoom').addEventListener('click', function () {
    SoundFX.click();
    leaveRoom(false);
  });

  return {
    get active() { return state.active; },
    get isHost() { return state.isHost; },
    get roomCode() { return state.roomCode; },
    get myId() { return state.myId; },
    get players() { return state.players; },
    get rivalVisuals() { return state.rivalVisuals; },
    get awaitingGuess() { return state.awaitingGuess; },

    getMyColorId: getMyColorId,
    getOrCreateRivalVisual: getOrCreateRivalVisual,
    clearGuessLock: clearGuessLock,
    clearMissAckTimer: clearMissAckTimer,
    submitGuess: submitGuess,
    submitMiss: submitMiss,
    enterSpectateMode: enterSpectateMode,
    hostStartMatch: hostStartMatch,
    hostAdvanceFromSummary: hostAdvanceFromSummary,
    hostReturnToLobby: hostReturnToLobby,
    leaveRoom: leaveRoom
  };
})();

/* بدء حلقة الرسم والتحديث الرئيسية للعبة */
requestAnimationFrame(loop);