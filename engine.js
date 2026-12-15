if (typeof RAW_CATS === 'undefined' || !Array.isArray(RAW_CATS)) {
  alert('تعذر تحميل ملف البيانات (احفر داتا.js). تأكد من وضع الملفين في نفس المجلد.');
}

/* ==========================================================================
   1. درجات الندرة السبع (المسافة، المدة، اللون، وسعة التعرج)
   ========================================================================== */
var TIERS = [
  { id: 0, n: 'شائع جدا',   m: 100, dur: 1.0, c: '#8f98a3', glow: 'rgba(143,152,163,0.45)', zigAmp: 6,  zigFreq: 5  },
  { id: 1, n: 'شائع',       m: 150, dur: 2.0, c: '#4f9d5c', glow: 'rgba(79,157,92,0.55)',   zigAmp: 10, zigFreq: 7  },
  { id: 2, n: 'جيدة',       m: 220, dur: 3.0, c: '#3d9ad6', glow: 'rgba(61,154,214,0.6)',   zigAmp: 14, zigFreq: 9  },
  { id: 3, n: 'نادر',       m: 310, dur: 4.0, c: '#8a63e0', glow: 'rgba(138,99,224,0.65)',  zigAmp: 18, zigFreq: 11 },
  { id: 4, n: 'نادر جدا',   m: 420, dur: 5.0, c: '#e0529c', glow: 'rgba(224,82,156,0.75)',  zigAmp: 22, zigFreq: 14 },
  { id: 5, n: 'أسطوري',     m: 560, dur: 6.0, c: '#f08a1c', glow: 'rgba(240,138,28,0.85)',  zigAmp: 26, zigFreq: 16 },
  { id: 6, n: 'فحل',        m: 750, dur: 7.0, c: '#f2c200', glow: 'rgba(242,194,0,0.95)',   zigAmp: 30, zigFreq: 18 }
];

/* ==========================================================================
   2. قاعدة البيانات المنقّحة: 75 فئة كاملة بدون تكرارات أو عناصر وهمية
   ========================================================================== */
var SAFE_RAW_CATS = (typeof RAW_CATS !== 'undefined' && Array.isArray(RAW_CATS)) ? RAW_CATS : [];

/* تحويل الوزن الرقمي إلى إحدى درجات الندرة الـ 7 */
function weightToTier(w) {
  if (w <= 9) return 0;   /* شائع جدا */
  if (w <= 11) return 1;  /* شائع */
  if (w <= 15) return 2;  /* جيدة */
  if (w <= 21) return 3;  /* نادر */
  if (w <= 31) return 4;  /* نادر جدا */
  if (w <= 80) return 5;  /* أسطوري */
  return 6;               /* فحل */
}

/* تطبيع النصوص العربية والإنجليزية:
   - يحذف التشكيل والمد والأرقام الهندية وعلامات الترقيم.
   - يحذف "ال" التعريف (المبدوءة بألف وصل فقط) قبل توحيد الهمزات حتى لا تتشوه كلمات مثل "ألمانيا" أو "إليسا". */
function norm(s) {
  if (s === null || s === undefined) return '';
  s = String(s)
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/ٱ/g, 'ا')
    .replace(/[کگ]/g, 'ك')
    .replace(/ی/g, 'ي')
    .replace(/پ/g, 'ب')
    .replace(/چ/g, 'ج')
    .replace(/ژ/g, 'ز')
    .replace(/ڤ/g, 'ف')
    .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x660); })
    .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x6F0); })
    .replace(/[^ء-يa-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  s = s.split(' ').map(function (w) {
    if (w.length >= 4 && w.indexOf('ال') === 0 && w !== 'الله' && w !== 'اللهم') {
      return w.slice(2);
    }
    return w;
  }).join('');

  return s
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .toLowerCase();
}

/* أزواج الحروف المتشابهة بصرياً أو صوتياً في لوحة المفاتيح العربية (تكلفة استبدال 0.5 بدل 1.0) */
var SIMILAR_AR_PAIRS = new Set([
  'عغ', 'غع',
  'صض', 'ضص',
  'طظ', 'ظط',
  'سص', 'صس',
  'تط', 'طت',
  'ذز', 'زذ',
  'زظ', 'ظز',
  'قك', 'كق',
  'دذ', 'ذد',
  'هح', 'حه'
]);

function getSubCost(a, b) {
  if (a === b) return 0;
  return SIMILAR_AR_PAIRS.has(a + b) ? 0.5 : 1.0;
}

/* مسافة Damerau-Levenshtein الموزونة والمحسّنة للذاكرة */
function lev(a, b) {
  var m = a.length, n = b.length, i, j;
  if (m === 0) return n;
  if (n === 0) return m;

  var prevPrev = new Array(n + 1);
  var prev = new Array(n + 1);
  var curr = new Array(n + 1);

  for (j = 0; j <= n; j++) prev[j] = j;

  for (i = 1; i <= m; i++) {
    curr[0] = i;
    for (j = 1; j <= n; j++) {
      var cost = getSubCost(a[i - 1], b[j - 1]);
      var best = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, prevPrev[j - 2] + 1.0);
      }
      curr[j] = best;
    }
    var tmp = prevPrev;
    prevPrev = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[n];
}

/* بناء مجموعة ثنائيات الأحرف (Bigrams) لحساب تشابه الحروف والمقاطع */
function bigrams(str) {
  var map = new Map();
  if (!str) return map;
  if (str.length < 2) {
    map.set(str, 1);
    return map;
  }
  for (var i = 0; i < str.length - 1; i++) {
    var bg = str.slice(i, i + 2);
    map.set(bg, (map.get(bg) || 0) + 1);
  }
  return map;
}

function diceSimilarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  var ba = bigrams(a);
  var bb = bigrams(b);
  var overlap = 0;
  ba.forEach(function (cntA, bg) {
    var cntB = bb.get(bg) || 0;
    if (cntB > 0) overlap += Math.min(cntA, cntB);
  });
  var total = Math.max(1, a.length - 1) + Math.max(1, b.length - 1);
  return (2 * overlap) / total;
}

/* استخراج مفاتيح البحث للاسم مع دعم كتابة (ألـ / إلـ) بدون همزة في بداية أو وسط الأسماء المركبة */
function aliasVariants(al) {
  var keys = [];
  var k = norm(al);
  if (k) keys.push(k);
  var stripped = String(al || '').replace(/[\u064B-\u065F\u0670\u0640]/g, '').trim();
  if (/(?:^|\s)[أإآٱ]ل/.test(stripped)) {
    var kNoHamza = norm(stripped.replace(/(^|\s)[أإآٱ]ل/g, '$1ال'));
    if (kNoHamza && kNoHamza.length >= 2 && keys.indexOf(kNoHamza) === -1) {
      keys.push(kNoHamza);
    }
  }
  return keys;
}

/* الفئات التي يُسمح فيها بقبول الاسم الفردي أو اللقب */
var PERSON_CATS = new Set([
  'شخصيات أردنية',
  'يوتيوبرز وصناع محتوى',
  'لاعبون كرة قدم',
  'مغنون وفرق عربية',
  'ممثلون وممثلات عرب',
  'مغنون وفرق أجنبية',
  'شخصيات تاريخية وقادة',
  'مدربو كرة قدم مشهورون'
]);

/* بادئات الألقاب المركبة التي تلتصق بالكلمة التي تليها (مثل: أبو ليلى، بني عطية، دي بروين) */
var COMPOUND_PREFIXES = new Set([
  'ابو', 'بو', 'ام', 'بن', 'بني', 'ابن', 'بنت', 'عبد', 'ال', 'ابا', 'ايت',
  'دي', 'فان', 'ديل', 'دا', 'دو', 'لا', 'لو', 'لي', 'سان', 'سانت', 'ماك', 'تير', 'فون',
  'de', 'van', 'del', 'da', 'di', 'la', 'le', 'el', 'san', 'saint', 'mc', 'mac', 'ter', 'von', 'ben'
]);

/* كلمات وألقاب عامة لا تُقبل وحدها كإجابة */
var IGNORED_PARTIALS = new Set([
  'ملك', 'ملكه', 'امير', 'اميره', 'دكتور', 'دكتوره', 'شيخ', 'سيد', 'سيده',
  'فرقه', 'عائله', 'شاب', 'مطرب', 'ثاني', 'اول', 'ثالث', 'جونيور', 'ظاهره',
  'الله', 'عرب', 'شرق', 'كوكب', 'فنان', 'ولي', 'عهد', 'لبنانيه', 'تونسيه', 'كويتيه', 'جزائريه'
]);

/* أسماء أولى شائعة جداً لا تُقبل مفردة عند وجود أكثر من شخص يحملها */
var COMMON_FIRST_NAMES = new Set([
  'محمد', 'احمد', 'علي', 'عمر', 'خالد', 'يوسف', 'ابراهيم', 'حسين', 'حسن',
  'عبدالله', 'طارق', 'سالم', 'كريم', 'ماجد', 'فيصل', 'سعيد', 'مصطفي', 'محمود',
  'مروان', 'ياسر', 'بدر', 'نواف', 'سلمان', 'فهد', 'راشد', 'وليد', 'سفيان',
  'ياسين', 'امين', 'عادل', 'سمير', 'هاني', 'رامي', 'نور', 'ساره', 'نانسي',
  'نوال', 'مايكل', 'ديفيد', 'لويس', 'كارلوس', 'سيرجيو', 'ماركوس', 'ماركو',
  'لوكاس', 'الكسندر', 'انطونيو', 'نيكولاس', 'كريستيان', 'روبرتو', 'فرناندو',
  'غابرييل', 'خافيير', 'اندريه', 'فيكتور', 'مارتن', 'داني', 'جواو', 'كيفن',
  'توماس', 'جون', 'بيتر', 'باولو', 'ايفان', 'مهدي', 'اناس', 'انس', 'ايمن', 'اسامه'
]);

/* تفكيك الاسم المركب إلى أجزاء ذكية مع الحفاظ على الكنى والألقاب المركبة */
function extractPersonParts(alias) {
  var clean = String(alias || '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[^ء-يa-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return [];

  var words = clean.split(' ');
  if (words.length < 2) return [];

  var groups = [];
  var i = 0;
  while (i < words.length) {
    var chunk = [words[i]];
    while (i + 1 < words.length && COMPOUND_PREFIXES.has(norm(words[i]))) {
      i++;
      chunk.push(words[i]);
    }
    groups.push(chunk.join(' '));
    i++;
  }

  if (groups.length < 2) return [];

  var parts = [];
  for (var g = 0; g < groups.length; g++) {
    var isLast = (g === groups.length - 1);
    var variants = aliasVariants(groups[g]);
    for (var v = 0; v < variants.length; v++) {
      var pk = variants[v];
      if (pk.length >= 3 && !IGNORED_PARTIALS.has(pk)) {
        parts.push({ key: pk, isLast: isLast });
      }
    }
  }
  return parts;
}

function addPartialKey(partialMap, pk, ti, name, isLast) {
  var list = partialMap.get(pk);
  if (!list) {
    partialMap.set(pk, [{ ti: ti, name: name, isLast: isLast }]);
    return;
  }
  for (var i = 0; i < list.length; i++) {
    if (list[i].name === name) {
      if (isLast) list[i].isLast = true;
      return;
    }
  }
  list.push({ ti: ti, name: name, isLast: isLast });
}

/* بناء الفئات وخرائط البحث السريعة مع دعم الأسماء المفردة والألقاب */
var CATS = SAFE_RAW_CATS.map(function (entry) {
  var isPersonCat = PERSON_CATS.has(entry[0]);
  var cat = {
    n: entry[0],
    q: entry[1],
    isPerson: isPersonCat,
    map: new Map(),
    partialMap: new Map(),
    names: [[], [], [], [], [], [], []],
    allEntries: [],
    totalCount: 0,
    maxT: 0
  };

  var items = String(entry[2] || '').split('|');
  items.forEach(function (chunk) {
    chunk = chunk.trim();
    if (!chunk) return;
    var colonIdx = chunk.lastIndexOf(':');
    var namesPart = colonIdx !== -1 ? chunk.slice(0, colonIdx) : chunk;
    var weight = colonIdx !== -1 ? parseInt(chunk.slice(colonIdx + 1), 10) : 10;
    if (isNaN(weight)) weight = 10;

    var ti = weightToTier(weight);
    var aliases = namesPart.split('/').map(function (x) { return x.trim(); }).filter(Boolean);
    if (!aliases.length) return;

    var existing = null;
    for (var ai = 0; ai < aliases.length && !existing; ai++) {
      var vs = aliasVariants(aliases[ai]);
      for (var vi = 0; vi < vs.length; vi++) {
        if (cat.map.has(vs[vi])) {
          existing = cat.map.get(vs[vi]);
          break;
        }
      }
    }

    var targetTi = existing ? existing.ti : ti;
    var targetName = existing ? existing.name : aliases[0];

    if (!existing) {
      cat.names[ti].push(targetName);
      cat.allEntries.push({ ti: ti, name: targetName, aliases: aliases });
      cat.totalCount++;
      if (ti > cat.maxT) cat.maxT = ti;
    }

    aliases.forEach(function (al) {
      aliasVariants(al).forEach(function (vk) {
        if (!cat.map.has(vk)) {
          cat.map.set(vk, {
            ti: targetTi,
            name: targetName,
            matchedAlias: al,
            corrected: false
          });
        }
      });

      if (isPersonCat) {
        extractPersonParts(al).forEach(function (part) {
          addPartialKey(cat.partialMap, part.key, targetTi, targetName, part.isLast);
        });
      }
    });
  });

  /* ترتيب المطابقات الجزئية من الأكثر شيوعاً إلى الأندر */
  cat.partialMap.forEach(function (list) {
    list.sort(function (a, b) { return a.ti - b.ti; });
  });

  return cat;
});

/* نظام تصحيح واقتراح ذكي يدعم الاسم الكامل والفردي واللقب */
function evaluateAnswer(cat, input, usedSet) {
  if (!cat || typeof input !== 'string') {
    return { status: 'invalid', message: 'اكتب كلمة أو إجابة واضحة أولاً.' };
  }

  /* حماية من النصوص الضخمة لمنع تجميد المتصفح في اللعب الجماعي */
  if (input.length > 120) {
    return { status: 'invalid', message: 'الإجابة طويلة جداً، اكتب اسماً مختصراً.' };
  }

  var k = norm(input);
  if (k.length < 2) {
    return { status: 'invalid', message: 'اكتب كلمة أو إجابة واضحة أولاً.' };
  }
  if (k.length > 80) {
    return { status: 'invalid', message: 'الإجابة طويلة جداً، اكتب اسماً مختصراً.' };
  }

  /* 1. تطابق مباشر أو بديل مسجل ضمن الفئة الحالية */
  var direct = cat.map.get(k);
  if (direct) {
    return {
      status: 'match',
      hit: {
        ti: direct.ti,
        name: direct.name,
        corrected: false,
        suggestion: null
      }
    };
  }

  /* 2. تطابق بالاسم الفردي أو اللقب في فئات الأشخاص */
  if (cat.isPerson && cat.partialMap.has(k)) {
    var candidates = cat.partialMap.get(k);

    if (candidates.length === 1) {
      var solo = candidates[0];
      return {
        status: 'match',
        hit: {
          ti: solo.ti,
          name: solo.name,
          corrected: false,
          suggestion: null
        }
      };
    }

    /* عند وجود أكثر من شخص بنفس اللقب (وليس اسماً أولاً شائعاً) يُقبل الأشهر غير المستخدم */
    var lastMatches = candidates.filter(function (c) { return c.isLast; });
    if (lastMatches.length >= 1 && lastMatches.length <= 4 && !COMMON_FIRST_NAMES.has(k)) {
      var unusedLast = null;
      for (var li = 0; li < lastMatches.length; li++) {
        if (!usedSet || !usedSet.has(cat.n + '|' + lastMatches[li].name)) {
          unusedLast = lastMatches[li];
          break;
        }
      }
      if (!unusedLast) {
        return {
          status: 'miss',
          message: 'ذكرت "' + lastMatches[0].name + '" سابقاً، اكتب الاسم الكامل لشخص آخر بنفس اللقب!'
        };
      }
      return {
        status: 'match',
        hit: {
          ti: unusedLast.ti,
          name: unusedLast.name,
          corrected: false,
          suggestion: null
        }
      };
    }

    return {
      status: 'miss',
      message: 'الاسم "' + input.trim().slice(0, 24) + '" مشترك لأكثر من شخص، اكتب الاسم مع اللقب!'
    };
  }

  /* 3. فحص التشابه الإملائي والمقطعي داخل الفئة الحالية (كامل + جزئي فريد) */
  var bestAutoUnused = null;
  var bestAutoUsed = null;
  var bestSuggest = null;

  function checkCandidate(v, key) {
    var isUsed = usedSet && usedSet.has(cat.n + '|' + v.name);
    var lenDiff = Math.abs(key.length - k.length);
    var maxLen = Math.max(key.length, k.length);
    var minLen = Math.min(key.length, k.length);

    if (maxLen < 3 || minLen < 3 || lenDiff > 3) return;

    var d = lev(k, key);
    var levSim = (maxLen - d) / maxLen;
    var bgSim = diceSimilarity(k, key);
    var sameStart = k[0] === key[0];
    var sameEnd = k[k.length - 1] === key[key.length - 1];

    var autoMaxDist = maxLen >= 10 ? 2.5 : (maxLen >= 6 ? 1.5 : (maxLen >= 4 ? 1.0 : 0.5));
    var minLevSim = maxLen === 3 ? 0.80 : (maxLen <= 5 ? 0.75 : 0.78);
    var minBgSim = maxLen === 3 ? 0.45 : (maxLen <= 5 ? 0.50 : 0.58);
    if (autoMaxDist > 0 && d <= autoMaxDist && levSim >= minLevSim && bgSim >= minBgSim && (sameStart || sameEnd)) {
      var autoScore = levSim * 0.65 + bgSim * 0.35;
      if (isUsed) {
        if (!bestAutoUsed || autoScore > bestAutoUsed.score) {
          bestAutoUsed = { score: autoScore, v: v };
        }
      } else {
        if (!bestAutoUnused || autoScore > bestAutoUnused.score) {
          bestAutoUnused = { score: autoScore, v: v };
        }
      }
      return;
    }

    if (isUsed) return;
    var suggestMaxDist = maxLen >= 8 ? 2 : 1;
    var suggestScore = levSim * 0.6 + bgSim * 0.4;
    if (
      d > 0 &&
      d <= suggestMaxDist &&
      levSim >= 0.72 &&
      bgSim >= 0.55 &&
      sameStart &&
      (maxLen >= 6 || sameEnd)
    ) {
      if (!bestSuggest || suggestScore > bestSuggest.score) {
        bestSuggest = { score: suggestScore, v: v };
      }
    }
  }

  cat.map.forEach(checkCandidate);

  if (cat.isPerson) {
    cat.partialMap.forEach(function (list, pKey) {
      if (list.length === 1 && pKey.length >= 4 && !cat.map.has(pKey)) {
        checkCandidate(list[0], pKey);
      }
    });
  }

  if (bestAutoUnused) {
    return {
      status: 'match',
      hit: {
        ti: bestAutoUnused.v.ti,
        name: bestAutoUnused.v.name,
        corrected: true,
        suggestion: bestAutoUnused.v.name
      }
    };
  }

  if (bestSuggest) {
    return {
      status: 'suggest',
      suggestion: bestSuggest.v.name,
      message: 'قصدك: ' + bestSuggest.v.name + '؟'
    };
  }

  if (bestAutoUsed) {
    return {
      status: 'match',
      hit: {
        ti: bestAutoUsed.v.ti,
        name: bestAutoUsed.v.name,
        corrected: true,
        suggestion: bestAutoUsed.v.name
      }
    };
  }

  return {
    status: 'miss',
    message: 'إجابة غير موجودة في هذه الفئة، حاول مرة ثانية!'
  };
}

/* ==========================================================================
   3. مؤثرات صوتية بتقنية Web Audio API مع حفظ حالة الصوت
   ========================================================================== */
var SoundFX = (function () {
  var ctx = null;
  var muted = false;
  try {
    muted = localStorage.getItem('dig-rare-muted') === '1';
  } catch (e) {}

  function ensure() {
    if (muted) return null;
    try {
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) ctx = new AC();
      }
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(function () {});
      }
    } catch (e) {
      return null;
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    var c = ensure();
    if (!c) return;
    try {
      var safeDur = Math.max(0.02, dur || 0.08);
      var safeFreq = Math.max(20, freq || 440);
      var t0 = c.currentTime + (delay || 0);
      var osc = c.createOscillator();
      var gain = c.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(safeFreq, t0);
      if (slideTo && slideTo > 0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + safeDur);
      }
      gain.gain.setValueAtTime(Math.max(0.001, vol || 0.08), t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + safeDur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + safeDur);
    } catch (e) {}
  }

  return {
    isMuted: function () { return muted; },
    toggle: function () {
      muted = !muted;
      try { localStorage.setItem('dig-rare-muted', muted ? '1' : '0'); } catch (e) {}
      if (!muted) tone(520, 0.08, 'square', 0.06);
      return muted;
    },
    click: function () { tone(440, 0.05, 'square', 0.05); },
    error: function () {
      tone(190, 0.14, 'sawtooth', 0.08, 130, 0);
      tone(140, 0.18, 'sawtooth', 0.08, 95, 0.12);
    },
    loseLife: function () {
      tone(330, 0.16, 'triangle', 0.1, 240, 0);
      tone(240, 0.18, 'triangle', 0.1, 160, 0.15);
      tone(160, 0.28, 'sawtooth', 0.09, 85, 0.30);
    },
    digTick: function (tierId) {
      var base = 110 + tierId * 28 + Math.random() * 40;
      tone(base, 0.06, tierId >= 4 ? 'sawtooth' : 'square', 0.045, base * 0.65);
    },
    tierFanfare: function (tierId) {
      if (tierId === 6) {
        tone(120, 0.65, 'sawtooth', 0.11, 520, 0);
        tone(523, 0.12, 'square', 0.08, null, 0.15);
        tone(659, 0.12, 'square', 0.08, null, 0.27);
        tone(784, 0.14, 'square', 0.09, null, 0.39);
        tone(1046, 0.35, 'square', 0.10, null, 0.52);
      } else if (tierId >= 4) {
        tone(440, 0.1, 'square', 0.07, null, 0);
        tone(587, 0.1, 'square', 0.07, null, 0.1);
        tone(880, 0.22, 'square', 0.08, null, 0.2);
      } else {
        tone(392, 0.09, 'square', 0.06, null, 0);
        tone(523, 0.15, 'square', 0.07, null, 0.09);
      }
    }
  };
})();