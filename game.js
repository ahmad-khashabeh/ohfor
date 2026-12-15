/* ==========================================================================
   5. منطق اللعب، الأرواح الثلاث، وملخص الجولة
   ========================================================================== */
function countRemainingInCat(cat) {
  if (!cat) return 0;
  var rem = 0;
  for (var i = 0; i < cat.allEntries.length; i++) {
    if (!S.used.has(cat.n + '|' + cat.allEntries[i].name)) {
      rem++;
    }
  }
  return rem;
}

function focusInput() {
  var inp = $('guessInput');
  if (!inp || inp.disabled) return;
  try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); }
}

function renderHearts() {
  var full = Math.max(0, S.lives);
  var empty = Math.max(0, 3 - full);
  $('hudHearts').textContent = '❤️'.repeat(full) + '🖤'.repeat(empty);
}

function pauseGameClock() {
  if (S.mode === 'online') return;
  if (S.pausedAt === 0 && (S.phase === 'ask' || S.digging)) {
    S.pausedAt = performance.now();
  }
}

function resumeGameClock() {
  if (S.pausedAt > 0) {
    var pausedMs = Math.max(0, performance.now() - S.pausedAt);
    S.pausedAt = 0;
    if (S.phase === 'ask') S.qEnd += pausedMs;
    if (S.digging) S.digStartTime += pausedMs;
    lastTime = performance.now();
  }
}

function updateModeBadge() {
  var badge = $('hudMode');
  if (S.screen === 'play') {
    badge.hidden = false;
    if (S.mode === 'online') {
      badge.textContent = 'غرفة ' + MP.roomCode;
    } else {
      badge.textContent = S.mode === 'rand' ? 'عشوائي' : 'مخصص';
    }
  } else {
    badge.hidden = true;
  }
}

function updateTimerUI(rem) {
  var fill = $('timerFill');
  var num = $('timerNum');
  var clampedRem = Math.max(0, Math.min(S.qLen, rem));
  var ratio = S.qLen > 0 ? Math.min(1, Math.max(0, clampedRem / S.qLen)) : 0;
  fill.style.transform = 'scaleX(' + ratio.toFixed(3) + ')';
  num.textContent = clampedRem.toFixed(1);
  var isLow = clampedRem <= 4.0;
  fill.classList.toggle('low', isLow);
  num.classList.toggle('low', isLow);
}

function shuffle(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
}

function nextRandomCat() {
  var attempts = 0;
  while (attempts < CATS.length + 2) {
    attempts++;
    if (!S.deck.length) {
      var available = CATS.filter(function (c) { return countRemainingInCat(c) > 0; });
      if (!available.length) return null;
      S.deck = shuffle(available);
      if (S.cat && S.deck.length > 1 && S.deck[S.deck.length - 1].n === S.cat.n) {
        var t = S.deck[0];
        S.deck[0] = S.deck[S.deck.length - 1];
        S.deck[S.deck.length - 1] = t;
      }
    }
    var candidate = S.deck.pop();
    if (countRemainingInCat(candidate) > 0) {
      return candidate;
    }
  }
  return null;
}

function goToMenu() {
  clearTimers();
  if (typeof MP !== 'undefined' && MP.active) MP.leaveRoom(true);
  document.body.classList.remove('mp-active');
  if ($('mpPodium')) $('mpPodium').hidden = true;
  if ($('onlineModal')) $('onlineModal').hidden = true;
  if ($('spectateCard')) $('spectateCard').hidden = true;
  if ($('endGuestWaitNote')) $('endGuestWaitNote').hidden = true;
  if ($('btnBackToLobby')) $('btnBackToLobby').hidden = true;
  if ($('btnSkip')) $('btnSkip').textContent = 'تخطّي (-❤️)';
  if ($('btnPlayAgain')) {
    $('btnPlayAgain').hidden = false;
    $('btnPlayAgain').textContent = 'العب مجدداً';
  }
  S.screen = 'menu';
  S.phase = 'idle';
  S.pausedAt = 0;
  S.digging = false;
  S.lives = 3;
  S.round = 0;
  S.totalMeters = 0;
  S.rabbitMeters = 0;
  S.rabbitOffsetX = 0;
  S.camY = 0;
  S.tunnelPoints = [];
  S.history = [];
  particles = [];
  shockwaves = [];

  renderHearts();
  updateModeBadge();
  $('hudRound').textContent = 'القائمة';
  $('hudDepth').textContent = '0';
  $('qCard').hidden = true;
  $('digBanner').hidden = true;
  $('catsModal').hidden = true;
  $('confirmExitModal').hidden = true;
  $('endModal').hidden = true;
  $('menuModal').hidden = false;
}

function startGame(mode, catIdx) {
  clearTimers();
  document.body.classList.remove('mp-active');
  if ($('endGuestWaitNote')) $('endGuestWaitNote').hidden = true;
  if ($('btnBackToLobby')) $('btnBackToLobby').hidden = true;
  if ($('btnSkip')) $('btnSkip').textContent = 'تخطّي (-❤️)';
  if ($('btnPlayAgain')) {
    $('btnPlayAgain').hidden = false;
    $('btnPlayAgain').textContent = 'العب مجدداً';
  }
  SoundFX.click();
  S.mode = mode;
  S.screen = 'play';
  S.pausedAt = 0;
  S.round = 0;
  S.totalMeters = 0;
  S.lives = 3;
  S.used = new Set();
  S.history = [];
  S.deck = [];
  S.cat = mode === 'custom' ? CATS[catIdx] : null;
  S.rabbitMeters = 0;
  S.rabbitOffsetX = 0;
  S.camY = 0;
  S.digging = false;
  S.tunnelPoints = [];
  particles = [];
  shockwaves = [];

  renderHearts();
  updateModeBadge();
  $('menuModal').hidden = true;
  $('catsModal').hidden = true;
  $('confirmExitModal').hidden = true;
  $('endModal').hidden = true;
  $('digBanner').hidden = true;
  $('qCard').hidden = false;
  $('qCard').classList.remove('minimized');

  startNextRound();
  focusInput();
}

function applyOnlineRoundData(data) {
  if (S.screen !== 'play' || S.mode !== 'online') return;
  MP.clearGuessLock();
  MP.clearMissAckTimer();

  S.cat = CATS[data.catIdx];
  S.round = data.round;
  S.lives = data.lives;
  S.totalMeters = data.meters;
  S.qLen = data.qLen;
  S.qEnd = performance.now() + S.qLen * 1000;
  S.phase = 'ask';

  renderHearts();
  updateModeBadge();
  $('hudRound').textContent = 'جولة ' + S.round;
  $('qCat').textContent = 'الفئة: ' + S.cat.n;
  $('qTitle').textContent = S.cat.q;
  $('qCount').textContent = data.remInCat < S.cat.totalCount
    ? ('الإجابات المتبقية: ' + data.remInCat + ' من ' + S.cat.totalCount)
    : ('عدد الإجابات المصنفة: ' + S.cat.totalCount);
  $('feedbackMsg').textContent = '';
  $('feedbackMsg').className = 'feedback-msg';
  $('digBanner').hidden = true;

  var qCard = $('qCard');
  qCard.hidden = false;
  qCard.classList.remove('minimized');

  var inp = $('guessInput');
  inp.value = '';
  inp.disabled = false;
  $('goBtn').disabled = false;
  $('goBtn').textContent = 'احفر';
  $('btnSkip').disabled = false;
  updateTimerUI(S.qLen);

  setTimeout(focusInput, 30);
}

function startNextRound() {
  if (S.screen !== 'play') return;
  if (S.mode === 'online') return;

  if (S.lives <= 0) {
    return endGame(false);
  }

  if (S.mode === 'rand') {
    S.cat = nextRandomCat();
    if (!S.cat) return endGame(true);
  } else if (countRemainingInCat(S.cat) === 0) {
    return endGame(true);
  }

  S.round++;
  var remInCat = countRemainingInCat(S.cat);

  S.qLen = Math.max(13, 20 - (S.round - 1));
  S.qEnd = performance.now() + S.qLen * 1000;
  S.phase = 'ask';

  updateModeBadge();
  $('hudRound').textContent = 'جولة ' + S.round;
  $('qCat').textContent = 'الفئة: ' + S.cat.n;
  $('qTitle').textContent = S.cat.q;
  $('qCount').textContent = remInCat < S.cat.totalCount
    ? ('الإجابات المتبقية: ' + remInCat + ' من ' + S.cat.totalCount)
    : ('عدد الإجابات المصنفة: ' + S.cat.totalCount);
  $('feedbackMsg').textContent = '';
  $('feedbackMsg').className = 'feedback-msg';
  $('digBanner').hidden = true;

  var qCard = $('qCard');
  qCard.hidden = false;
  qCard.classList.remove('minimized');

  var inp = $('guessInput');
  inp.value = '';
  inp.disabled = false;
  $('goBtn').disabled = false;
  $('goBtn').textContent = 'احفر';
  $('btnSkip').disabled = false;
  updateTimerUI(S.qLen);

  setTimeout(focusInput, 30);
}

function applyGuessOutcome(evalRes) {
  if (S.mode === 'online' && typeof MP !== 'undefined') {
    MP.clearGuessLock();
    var lateAcceptedMatch = (S.phase === 'miss' && evalRes && evalRes.status === 'match' && S.lives > 0);
    if (S.phase !== 'ask' && !lateAcceptedMatch) return;
    $('goBtn').disabled = false;
    $('goBtn').textContent = 'احفر';
  }

  var fb = $('feedbackMsg');
  var card = $('qCard');

  if (evalRes.status === 'suggest') {
    SoundFX.error();
    fb.className = 'feedback-msg';
    fb.textContent = '';
    fb.appendChild(document.createTextNode('قصدك: '));

    var sugBtn = document.createElement('button');
    sugBtn.type = 'button';
    sugBtn.className = 'suggest-pill';
    sugBtn.textContent = evalRes.suggestion;
    sugBtn.title = 'اضغط لاعتماد هذه الإجابة فوراً';
    sugBtn.addEventListener('click', function () {
      if (S.phase !== 'ask') return;
      $('guessInput').value = evalRes.suggestion;
      focusInput();
      handleGuessSubmit({ preventDefault: function () {} });
    });

    fb.appendChild(sugBtn);
    fb.appendChild(document.createTextNode('؟ (اضغط للاعتماد)'));

    card.classList.remove('shake');
    void card.offsetWidth;
    card.classList.add('shake');
    if (S.mode === 'online') focusInput();
    return;
  }

  if (evalRes.status !== 'match') {
    SoundFX.error();
    fb.textContent = evalRes.message || 'إجابة غير صحيحة!';
    fb.className = 'feedback-msg err';
    card.classList.remove('shake');
    void card.offsetWidth;
    card.classList.add('shake');
    if (S.mode === 'online') focusInput();
    return;
  }

  var hit = evalRes.hit;

  if (hit.corrected && hit.suggestion) {
    fb.className = 'feedback-msg';
    fb.textContent = 'تم اعتماد وتصحيح: ' + hit.suggestion;
  }

  var tier = TIERS[hit.ti];
  S.history.push({
    name: hit.name,
    cat: S.cat ? S.cat.n : '',
    tier: tier,
    meters: tier.m
  });

  S.phase = 'dig';
  S.activeTier = tier;
  S.digStartMeters = S.rabbitMeters;
  S.totalMeters = typeof evalRes.totalMeters === 'number'
    ? evalRes.totalMeters
    : (S.totalMeters + tier.m);
  S.digTargetMeters = S.totalMeters;
  S.digStartTime = performance.now();
  S.digDuration = tier.dur;
  S.digging = true;
  S.soundTickAcc = 0;

  $('guessInput').disabled = true;
  $('goBtn').disabled = true;
  $('goBtn').textContent = 'احفر';
  $('btnSkip').disabled = true;
  qCard.classList.add('minimized');

  var banner = $('digBanner');
  banner.style.setProperty('--tier-color', tier.c);
  banner.style.setProperty('--tier-glow', tier.glow);
  banner.className = 'dig-banner' + (tier.id === 6 ? ' ultimate' : '');
  $('bannerTier').textContent = tier.n;
  $('bannerMeters').textContent = '+' + tier.m + ' م';
  $('bannerNote').textContent = hit.corrected ? ('تم التصحيح ← ' + hit.name) : hit.name;
  banner.hidden = false;

  shockwaves.push({
    m: S.rabbitMeters + (6 / PX_PER_M),
    ox: 0,
    r: 8,
    alpha: 1,
    c: tier.c
  });

  SoundFX.tierFanfare(tier.id);
}

function handleGuessSubmit(ev) {
  ev.preventDefault();
  if (S.phase !== 'ask') return;

  var raw = $('guessInput').value;
  if (!raw.trim()) return;

  /* في طور الأونلاين: العميل يرسل النص الخام فقط والمضيف يتحقق ويحسب */
  if (S.mode === 'online') {
    MP.submitGuess(raw);
    return;
  }

  var fb = $('feedbackMsg');
  var card = $('qCard');

  /* التريك السري: "رنتيسي" يعطي دائماً أعلى فئة (فحل)! */
  var isRantisi = norm(raw) === norm('رنتيسي');
  var evalRes = isRantisi
    ? { status: 'match', hit: { ti: 6, name: 'رنتيسي', corrected: false, suggestion: null } }
    : evaluateAnswer(S.cat, raw, S.used);

  if (evalRes.status === 'match') {
    var hit = evalRes.hit;
    if (!isRantisi && S.used.has(S.cat.n + '|' + hit.name)) {
      SoundFX.error();
      fb.textContent = 'ذكرت "' + hit.name + '" سابقاً، جرّب غيرها!';
      fb.className = 'feedback-msg err';
      card.classList.remove('shake');
      void card.offsetWidth;
      card.classList.add('shake');
      return;
    }
    if (!isRantisi) {
      S.used.add(S.cat.n + '|' + hit.name);
    }
  }

  applyGuessOutcome(evalRes);
}

function onDigComplete() {
  if (S.screen !== 'play') return;
  S.phase = 'between';
  if (S.mode === 'online') {
    later(function () {
      $('digBanner').hidden = true;
      if (S.screen === 'play' && S.mode === 'online' && S.phase === 'between') {
        var qCard = $('qCard');
        qCard.hidden = false;
        qCard.classList.remove('minimized');
        $('guessInput').disabled = true;
        $('goBtn').disabled = true;
        $('btnSkip').disabled = true;
        var fb = $('feedbackMsg');
        fb.className = 'feedback-msg';
        fb.textContent = '✅ أحسنت! بانتظار انتهاء وقت الجولة لبقية اللاعبين...';
      }
    }, 650);
    return;
  }
  later(function () {
    $('digBanner').hidden = true;
    startNextRound();
  }, 650);
}

function applyMissOutcome(reason, newLives, rareHint, completedAll) {
  if (S.mode === 'online' && typeof MP !== 'undefined') {
    MP.clearGuessLock();
    MP.clearMissAckTimer();
  }

  S.phase = 'miss';
  $('guessInput').disabled = true;
  $('goBtn').disabled = true;
  $('goBtn').textContent = 'احفر';
  $('btnSkip').disabled = true;

  if (completedAll) {
    SoundFX.tierFanfare(4);
    var fbDone = $('feedbackMsg');
    fbDone.className = 'feedback-msg';
    fbDone.textContent = '🏆 ختمت جميع إجابات الفئة بالكامل!';
    if (S.mode === 'online') {
      later(function () { MP.enterSpectateMode(true); }, 1400);
    }
    return;
  }

  SoundFX.loseLife();

  S.lives = Math.max(0, newLives);
  renderHearts();

  var prefix = reason === 'skip' ? 'تخطّيت السؤال (-❤️).' : 'انتهى الوقت (-❤️).';
  var fb = $('feedbackMsg');
  fb.className = 'feedback-msg err';

  if (rareHint) {
    fb.textContent = prefix + ' إجابة نادرة: ' + rareHint;
  } else {
    fb.textContent = prefix + ' حاول في السؤال القادم!';
  }

  if (S.mode === 'online') {
    if (S.lives <= 0) {
      later(function () { MP.enterSpectateMode(false); }, 1500);
    }
    return;
  }

  if (S.lives > 0) {
    later(startNextRound, 2000);
  } else {
    later(function () { endGame(false); }, 2100);
  }
}

function handleMiss(reason) {
  if (S.phase !== 'ask') return;

  /* في طور الأونلاين: المضيف هو الذي يخصم الروح ويبعث النتيجة المعتمدة */
  if (S.mode === 'online') {
    if (MP.awaitingGuess) return;
    S.phase = 'miss';
    $('guessInput').disabled = true;
    $('goBtn').disabled = true;
    $('btnSkip').disabled = true;
    MP.submitMiss(reason);
    return;
  }

  var nextLives = Math.max(0, S.lives - 1);
  var rareHint = null;
  if (S.mode === 'rand' && S.cat) {
    var unusedRare = S.cat.allEntries.filter(function (e) {
      return !S.used.has(S.cat.n + '|' + e.name);
    }).sort(function (a, b) { return b.ti - a.ti; });
    rareHint = unusedRare.length
      ? unusedRare[0].name
      : S.cat.names[S.cat.maxT][0];
  }

  applyMissOutcome(reason, nextLives, rareHint, false);
}

function getRankTitle(meters) {
  if (meters < 500) return 'خلد مبتدئ';
  if (meters < 1200) return 'حفّار نشيط';
  if (meters < 2400) return 'صيّاد الكنوز';
  if (meters < 4000) return 'فحل التراب';
  return 'فحل الفحول الأسطوري';
}

function getBestStorageKey(mode, catName) {
  return mode === 'rand' ? 'dig-rare-v5-rand' : 'dig-rare-v5-cat-' + catName;
}

function getSavedBest(mode, catName) {
  try {
    return parseInt(localStorage.getItem(getBestStorageKey(mode, catName)) || '0', 10) || 0;
  } catch (e) {
    return 0;
  }
}

function endGame(completedAll) {
  clearTimers();
  if (typeof MP !== 'undefined') {
    MP.clearGuessLock();
    MP.clearMissAckTimer();
  }
  S.screen = 'end';
  S.phase = 'end';
  S.pausedAt = 0;
  updateModeBadge();
  $('qCard').hidden = true;
  $('spectateCard').hidden = true;
  $('digBanner').hidden = true;
  $('confirmExitModal').hidden = true;
  $('endModal').hidden = false;

  $('endTitle').textContent = completedAll
    ? (S.mode === 'custom' ? '🏆 ختمت الفئة بالكامل!' : '🏆 أنهيت جميع الفئات!')
    : 'انتهى الحفر!';
  $('endDepth').textContent = S.totalMeters + ' م';
  $('endRank').textContent = getRankTitle(S.totalMeters);

  var catLabel = S.mode === 'custom' && S.cat ? S.cat.n : '';
  var storageKey = getBestStorageKey(S.mode, catLabel);
  var best = getSavedBest(S.mode, catLabel);
  var scopeLabel = S.mode === 'custom' ? ('في فئة ' + catLabel) : 'في الوضع العشوائي';

  if (S.totalMeters > best) {
    best = S.totalMeters;
    try { localStorage.setItem(storageKey, String(best)); } catch (e2) {}
    $('endBest').textContent = '🎉 رقم قياسي جديد ' + scopeLabel + ': ' + best + ' م';
  } else {
    $('endBest').textContent = 'أفضل عمق ' + scopeLabel + ': ' + best + ' م';
  }

  var podiumEl = $('mpPodium');
  var guestWaitEl = $('endGuestWaitNote');
  var backLobbyBtn = $('btnBackToLobby');
  if (S.mode === 'online' && MP.players.length > 0) {
    podiumEl.hidden = false;
    podiumEl.textContent = '';

    var podiumTitle = document.createElement('div');
    podiumTitle.style.fontSize = '13px';
    podiumTitle.style.fontWeight = '900';
    podiumTitle.style.marginBottom = '4px';
    podiumTitle.textContent = '🏆 الترتيب النهائي للغرفة';
    podiumEl.appendChild(podiumTitle);

    var ranked = MP.players.slice().sort(function (a, b) {
      if (b.meters !== a.meters) return b.meters - a.meters;
      var aBest = a.bestHit ? a.bestHit.m : 0;
      var bBest = b.bestHit ? b.bestHit.m : 0;
      return bBest - aBest;
    });
    var myRank = 1;
    var topMeters = ranked[0].meters;
    var topBestHit = ranked[0].bestHit ? ranked[0].bestHit.m : 0;
    var isTopTie = ranked.length > 1 && ranked[1].meters === topMeters && ((ranked[1].bestHit ? ranked[1].bestHit.m : 0) === topBestHit);

    ranked.forEach(function (p, idx) {
      var pBestM = p.bestHit ? p.bestHit.m : 0;
      var tiedFirst = (p.meters === topMeters && pBestM === topBestHit && topMeters > 0);
      var displayPos = tiedFirst ? 0 : idx;
      if (p.id === MP.myId) myRank = displayPos + 1;

      var row = document.createElement('div');
      row.className = 'podium-row' + (displayPos === 0 ? ' first' : '');
      var medal = displayPos === 0 ? '🥇' : (displayPos === 1 ? '🥈' : (displayPos === 2 ? '🥉' : '#' + (displayPos + 1)));
      var bestTxt = p.bestHit ? ('أقوى إجابة: ' + p.bestHit.name + ' (+' + p.bestHit.m + 'م)') : 'بدون إجابات';
      var discTag = p.disconnected ? ' (انقطع اتصاله)' : '';

      var leftWrap = document.createElement('div');
      leftWrap.style.display = 'flex';
      leftWrap.style.alignItems = 'center';
      leftWrap.style.gap = '8px';
      leftWrap.appendChild(createMiniRabbitCanvas(p.colorId, 2));

      /* بناء آمن لعناصر النص عبر textContent لمنع حقن HTML/XSS */
      var txtDiv = document.createElement('div');
      var nameLine = document.createElement('div');
      nameLine.textContent = medal + ' ' + p.name + (p.id === MP.myId ? ' (أنت)' : '') + discTag;
      var bestLine = document.createElement('small');
      bestLine.style.color = '#6e5d50';
      bestLine.textContent = bestTxt;
      txtDiv.appendChild(nameLine);
      txtDiv.appendChild(bestLine);
      leftWrap.appendChild(txtDiv);

      var scoreDiv = document.createElement('div');
      scoreDiv.style.fontSize = '16px';
      scoreDiv.style.color = 'var(--orange-dark)';
      scoreDiv.textContent = p.meters + ' م';

      row.appendChild(leftWrap);
      row.appendChild(scoreDiv);
      podiumEl.appendChild(row);
    });

    if (myRank === 1) {
      $('endTitle').textContent = isTopTie ? '🥇 تعادل في المركز الأول!' : '🥇 المركز الأول في الغرفة!';
    } else {
      $('endTitle').textContent = '🏆 انتهى السباق الجماعي!';
    }
    $('endBest').textContent = 'ترتيبك: المركز #' + myRank + ' من أصل ' + ranked.length + ' لاعبين';
    if (MP.isHost) {
      $('btnPlayAgain').hidden = false;
      $('btnPlayAgain').textContent = 'مباراة جديدة 🔄';
      if (backLobbyBtn) backLobbyBtn.hidden = false;
      if (guestWaitEl) guestWaitEl.hidden = true;
    } else {
      $('btnPlayAgain').hidden = true;
      if (backLobbyBtn) backLobbyBtn.hidden = true;
      if (guestWaitEl) {
        guestWaitEl.textContent = '⏳ بانتظار صانع الغرفة لبدء جيم جديد أو العودة للغرفة...';
        guestWaitEl.hidden = false;
      }
    }
  } else {
    if (podiumEl) podiumEl.hidden = true;
    if (guestWaitEl) guestWaitEl.hidden = true;
    if (backLobbyBtn) backLobbyBtn.hidden = true;
    $('btnPlayAgain').hidden = false;
    $('btnPlayAgain').textContent = 'العب مجدداً';
  }

  /* عرض ملخص إجابات الجولة */
  var summaryBox = $('runSummaryBox');
  var historyList = $('endHistoryList');
  historyList.innerHTML = '';

  if (S.history.length > 0) {
    summaryBox.hidden = false;
    $('endHitsCount').textContent = 'الإجابات الصحيحة: ' + S.history.length;

    var bestHit = S.history[0];
    for (var i = 1; i < S.history.length; i++) {
      if (S.history[i].meters > bestHit.meters) bestHit = S.history[i];
    }
    $('endBestHit').textContent = 'أعمق ضربة: ' + bestHit.name + ' (+' + bestHit.meters + 'م)';

    S.history.forEach(function (item) {
      var row = document.createElement('div');
      row.className = 'history-row';

      var left = document.createElement('div');
      left.className = 'history-answer';
      var titleSpan = document.createElement('span');
      titleSpan.textContent = item.name;
      left.appendChild(titleSpan);

      if (S.mode === 'rand' || S.mode === 'online') {
        var catSmall = document.createElement('small');
        catSmall.textContent = item.cat;
        left.appendChild(catSmall);
      }

      var badge = document.createElement('span');
      badge.className = 'history-badge';
      badge.style.background = item.tier.c;
      badge.textContent = item.tier.n + ' +' + item.meters + 'م';

      row.appendChild(left);
      row.appendChild(badge);
      historyList.appendChild(row);
    });
  } else {
    summaryBox.hidden = true;
  }
}

/* ==========================================================================
   6. تهيئة الأزرار وشبكة الفئات مع البحث الفوري والأرقام القياسية
   ========================================================================== */
$('btnSound').textContent = SoundFX.isMuted() ? '🔇' : '🔊';

var legendEl = $('tiersLegend');
TIERS.forEach(function (t) {
  var div = document.createElement('div');
  div.className = 'tier-item';
  div.innerHTML =
    '<span><i class="tier-dot" style="background:' + t.c + '"></i>' + t.n + '</span>' +
    '<span class="tier-stats">+' + t.m + ' م</span>';
  legendEl.appendChild(div);
});

var catsGridEl = $('catsGrid');
function renderCategoryButtons(filterText) {
  catsGridEl.innerHTML = '';
  var q = norm(filterText || '');
  CATS.forEach(function (c, idx) {
    if (q && norm(c.n).indexOf(q) === -1 && norm(c.q).indexOf(q) === -1) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cat-choice';

    var bestForCat = getSavedBest('custom', c.n);
    var bestBadgeHtml = bestForCat > 0
      ? '<span class="cat-best-tag">أفضل: ' + bestForCat + ' م</span>'
      : '';

    btn.innerHTML = '<span>' + c.n + '</span><small>' + c.totalCount + ' إجابة</small>' + bestBadgeHtml;
    btn.addEventListener('click', function () {
      startGame('custom', idx);
    });
    catsGridEl.appendChild(btn);
  });
  if (!catsGridEl.children.length) {
    var emptyEl = document.createElement('div');
    emptyEl.className = 'cats-empty';
    emptyEl.textContent = 'لا توجد فئات مطابقة لبحثك.';
    catsGridEl.appendChild(emptyEl);
  }
}
renderCategoryButtons('');

$('catSearch').addEventListener('input', function (e) {
  renderCategoryButtons(e.target.value);
});

$('btnStartRand').addEventListener('click', function () { startGame('rand'); });
$('btnOpenCats').addEventListener('click', function () {
  SoundFX.click();
  $('catSearch').value = '';
  renderCategoryButtons('');
  $('menuModal').hidden = true;
  $('catsModal').hidden = false;
});
$('btnCatsBack').addEventListener('click', function () {
  SoundFX.click();
  $('catsModal').hidden = true;
  $('menuModal').hidden = false;
});
$('btnPlayAgain').addEventListener('click', function () {
  if (S.mode === 'online') {
    if (MP.isHost) MP.hostStartMatch();
    return;
  }
  if (S.mode === 'rand') startGame('rand');
  else startGame('custom', CATS.indexOf(S.cat));
});
$('btnBackToLobby').addEventListener('click', function () {
  if (S.mode === 'online' && MP.isHost) {
    SoundFX.click();
    MP.hostReturnToLobby();
  }
});
$('btnToMenu').addEventListener('click', function () {
  SoundFX.click();
  goToMenu();
});
function closeExitConfirm() {
  $('confirmExitModal').hidden = true;
  resumeGameClock();
  focusInput();
}

$('btnExit').addEventListener('click', function () {
  SoundFX.click();
  if (S.screen === 'play') {
    pauseGameClock();
    $('confirmExitModal').hidden = false;
  } else {
    goToMenu();
  }
});

$('btnConfirmExitYes').addEventListener('click', function () {
  SoundFX.click();
  S.pausedAt = 0;
  $('confirmExitModal').hidden = true;
  goToMenu();
});

$('btnConfirmExitNo').addEventListener('click', function () {
  SoundFX.click();
  closeExitConfirm();
});

$('confirmExitModal').addEventListener('click', function (e) {
  if (e.target === $('confirmExitModal')) closeExitConfirm();
});

$('catsModal').addEventListener('click', function (e) {
  if (e.target === $('catsModal')) {
    $('catsModal').hidden = true;
    $('menuModal').hidden = false;
  }
});

document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  if (!$('confirmExitModal').hidden) {
    closeExitConfirm();
  } else if (!$('catsModal').hidden) {
    $('catsModal').hidden = true;
    $('menuModal').hidden = false;
  }
});
$('btnSound').addEventListener('click', function () {
  var muted = SoundFX.toggle();
  $('btnSound').textContent = muted ? '🔇' : '🔊';
});
$('btnSkip').addEventListener('click', function () { handleMiss('skip'); });
$('guessForm').addEventListener('submit', handleGuessSubmit);

document.addEventListener('visibilitychange', function () {
  if (document.hidden) {
    pauseGameClock();
  } else if ($('confirmExitModal').hidden) {
    resumeGameClock();
  }
});