/* =========================================================
   고기량 · 원가 계산기 — 동작 스크립트 (외부 전송 없음, 전부 브라우저 안에서 계산)
   ========================================================= */
(function () {
  'use strict';

  var fmt = new Intl.NumberFormat('ko-KR');

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function num(el) { var v = parseFloat(el && el.value); return isFinite(v) ? v : 0; }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function roundUp(v, unit) { return Math.ceil((v - 1e-9) / unit) * unit; }
  function won(v) { return fmt.format(Math.round(v)) + '원'; }
  function gram(v) { return fmt.format(Math.round(v)) + 'g'; }

  /* ---------------- 탭 전환 ---------------- */
  var tabs = $$('.tab');
  var panels = { camping: $('#panel-camping'), cost: $('#panel-cost') };

  function showTab(name) {
    if (!panels[name]) name = 'camping';
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-tab') === name;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.setAttribute('tabindex', on ? '0' : '-1');
    });
    Object.keys(panels).forEach(function (key) {
      var p = panels[key];
      var on = key === name;
      p.hidden = !on;
    });
    try {
      if (history.replaceState) history.replaceState(null, '', '#' + name);
      else location.hash = name;
    } catch (err) { /* file:// 등에서 해시 갱신이 막혀도 탭 전환은 계속 */ }
  }

  tabs.forEach(function (t) {
    t.addEventListener('click', function () { showTab(t.getAttribute('data-tab')); });
    t.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      var i = tabs.indexOf(t);
      var next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      next.focus();
      showTab(next.getAttribute('data-tab'));
    });
  });

  var initial = (location.hash || '').replace('#', '');
  showTab(initial === 'cost' ? 'cost' : 'camping');

  /* ---------------- 복사 유틸 ---------------- */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (err) {
      return false;
    }
  }

  function flash(btn, node, ok, label) {
    if (btn.classList.contains('is-done')) return;
    node.textContent = ok ? label : '복사가 막혔습니다. 결과를 길게 눌러 직접 복사해 주세요.';
    if (ok) {
      var labelEl = btn.querySelector('.btn-label') || btn;
      var prev = labelEl.textContent;
      btn.classList.add('is-done');
      labelEl.textContent = '복사되었습니다';
      setTimeout(function () {
        btn.classList.remove('is-done');
        labelEl.textContent = prev;
        node.textContent = '';
      }, 2200);
    }
  }

  function trimNum(v, digits) { return String(Number(v.toFixed(digits))); }

  /* =========================================================
     탭 1 — 캠핑·홈파티 고기량
     ========================================================= */
  var PER_PERSON = { heavy: 300, normal: 220, light: 150, child: 100 };
  var STYLE_FACTOR = { main: 1, side: 0.7 };

  var PRESETS = {
    pork: [
      { name: '삼겹살', pct: 60 },
      { name: '목살', pct: 40 }
    ],
    mix: [
      { name: '소 등심·부채살', pct: 50 },
      { name: '삼겹살', pct: 50 }
    ],
    bbq: [
      { name: '삼겹살', pct: 35 },
      { name: '목살', pct: 25 },
      { name: '소 척아이롤', pct: 25 },
      { name: '닭다리살', pct: 15 }
    ],
    beef: [
      { name: '소 등심·살치', pct: 100 }
    ],
    chicken: [
      { name: '닭다리살', pct: 60 },
      { name: '목살', pct: 40 }
    ]
  };

  var campForm = $('#camping-form');
  var campPreset = 'pork';
  var campCuts = PRESETS.pork;
  var campText = '';
  var campReady = false;

  function readCampCuts() {
    if (campPreset !== 'custom') return PRESETS[campPreset].map(function (c) { return { name: c.name, pct: c.pct }; });
    var rows = [1, 2, 3].map(function (i) {
      return {
        name: ($('#c-n' + i).value || '').trim() || ('부위 ' + i),
        pct: clamp(num($('#c-r' + i)), 0, 100)
      };
    }).filter(function (c) { return c.pct > 0; });
    var sum = rows.reduce(function (a, c) { return a + c.pct; }, 0);
    if (!rows.length) return [];
    if (Math.abs(sum - 100) > 0.01 && sum > 0) {
      rows = rows.map(function (c) { return { name: c.name, pct: (c.pct / sum) * 100 }; });
    }
    return rows;
  }

  function renderRatioView(cuts, isCustom, sumRaw) {
    var box = $('#c-ratio-view');
    if (!cuts.length) {
      box.innerHTML = '<span class="rb-note">부위 비율을 입력해 주세요.</span>';
      return;
    }
    var html = cuts.map(function (c) {
      return '<span class="rb-item"><b>' + escapeHtml(c.name) + '</b> <span>' + Math.round(c.pct) + '%</span></span>';
    }).join('');
    if (isCustom && Math.abs(sumRaw - 100) > 0.01) {
      html += '<span class="rb-note">합계 ' + Math.round(sumRaw) + '% → 비례 배분</span>';
    }
    box.innerHTML = html;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function renderCamping() {
    var heavy = clamp(num($('#c-heavy')), 0, 50);
    var normal = clamp(num($('#c-normal')), 0, 50);
    var light = clamp(num($('#c-light')), 0, 50);
    var child = clamp(num($('#c-child')), 0, 50);
    var styleEl = $('input[name="c-style"]:checked');
    var style = styleEl ? styleEl.value : 'main';
    var factor = STYLE_FACTOR[style] || 1;

    var adults = heavy + normal + light;
    var heads = adults + child;

    var rawSum = 0;
    if (campPreset === 'custom') {
      rawSum = [1, 2, 3].reduce(function (a, i) { return a + clamp(num($('#c-r' + i)), 0, 100); }, 0);
    }
    campCuts = readCampCuts();
    renderRatioView(campCuts, campPreset === 'custom', rawSum);

    var totalRaw = (heavy * PER_PERSON.heavy + normal * PER_PERSON.normal + light * PER_PERSON.light + child * PER_PERSON.child) * factor;

    var totalEl = $('#c-total');
    var subEl = $('#c-sub');
    var listEl = $('#c-breakdown');
    var sideEl = $('#c-sides');
    var copyBtn = $('#c-copy');

    if (!heads || totalRaw <= 0 || !campCuts.length) {
      totalEl.innerHTML = '0<small>g</small>';
      subEl.textContent = heads ? '부위 비율을 입력해 주세요.' : '인원을 입력해 주세요.';
      listEl.innerHTML = '<li class="empty">아직 계산된 값이 없습니다.</li>';
      sideEl.innerHTML = '<li class="empty">—</li>';
      copyBtn.disabled = true;
      campReady = false;
      campText = '';
      return;
    }

    var items = campCuts.map(function (c) {
      var g = totalRaw * c.pct / 100;
      return { name: c.name, pct: c.pct, buy: roundUp(g, 100) };
    });
    var totalBuy = items.reduce(function (a, c) { return a + c.buy; }, 0);
    var maxBuy = Math.max.apply(null, items.map(function (c) { return c.buy; }));

    if (totalBuy >= 1000) {
      totalEl.innerHTML = trimNum(totalBuy / 1000, 2) + '<small>kg</small>';
    } else {
      totalEl.innerHTML = fmt.format(totalBuy) + '<small>g</small>';
    }

    var styleLabel = style === 'side' ? '찌개·밥·라면 곁들임' : '고기 메인';
    subEl.textContent = '총 ' + gram(totalBuy) + ' · 1인당 평균 ' + gram(totalBuy / heads) + ' · ' + styleLabel;

    listEl.innerHTML = items.map(function (c) {
      var w = Math.max(4, Math.round(c.buy / maxBuy * 100));
      return '<li><span class="cut-name">' + escapeHtml(c.name) + '</span>' +
        '<span class="cut-amount">' + gram(c.buy) + '</span>' +
        '<span class="cut-bar"><i style="width:' + w + '%"></i></span></li>';
    }).join('');

    var salt = Math.max(1, Math.round(heads * 2));
    var veg = roundUp(heads * 80, 50);
    var garlic = heads * 2;
    var ssamjang = heads * 20;
    var charcoal = Math.max(1, Math.ceil(heads / 3));

    var sides = [
      { label: '소금 (후추 약간)', val: salt + 'g' },
      { label: '쌈채소 (상추·깻잎)', val: gram(veg) },
      { label: '마늘', val: garlic + '쪽' },
      { label: '쌈장', val: ssamjang + 'g' },
      { label: '참숯 (3인당 1kg)', val: charcoal + 'kg' }
    ];
    if (style === 'side') {
      sides.push({ label: '밥·면 (2인당 라면 1봉)', val: heads + '공기 · ' + Math.ceil(heads / 2) + '봉' });
    }

    sideEl.innerHTML = sides.map(function (s) {
      return '<li><span class="s-label">' + s.label + '</span><span class="s-val">' + s.val + '</span></li>';
    }).join('');

    campText = [
      '🔥 캠핑·홈파티 고기량 계산',
      '성인 ' + adults + '명 · 어린이 ' + child + '명 · ' + styleLabel,
      '총 필요량: ' + gram(totalBuy),
      '',
      items.map(function (c) { return '· ' + c.name + ' ' + gram(c.buy); }).join('\n'),
      '',
      '곁들임: 소금 ' + salt + 'g, 쌈채소 ' + gram(veg) + ', 마늘 ' + garlic + '쪽, 쌈장 ' + ssamjang + 'g, 숯 ' + charcoal + 'kg',
      '※ 100g 단위 올림 기준'
    ].join('\n');

    campReady = true;
    copyBtn.disabled = false;
  }

  if (campForm) {
    campForm.addEventListener('input', renderCamping);
    campForm.addEventListener('change', renderCamping);
  }

  $$('#c-presets .chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      campPreset = chip.getAttribute('data-preset');
      $$('#c-presets .chip').forEach(function (c) { c.classList.toggle('is-active', c === chip); });
      var custom = $('#c-custom');
      custom.hidden = campPreset !== 'custom';
      if (campPreset === 'custom') $('#c-r1').focus();
      renderCamping();
    });
  });

  var cCopyBtn = $('#c-copy');
  if (cCopyBtn) {
    cCopyBtn.addEventListener('click', function () {
      if (!campReady || !campText) return;
      copyText(campText).then(function (ok) { flash(cCopyBtn, $('#c-copied'), ok, '단톡방에 붙여 넣을 결과를 복사했습니다.'); });
    });
  }

  /* =========================================================
     탭 2 — 정육·외식 수율·원가율
     ========================================================= */
  var costForm = $('#cost-form');
  var costText = '';
  var costReady = false;

  function syncChips(containerSel, attr, value) {
    $$(containerSel + ' .chip').forEach(function (c) {
      var on = parseFloat(c.getAttribute(attr)) === value;
      c.classList.toggle('is-active', on);
    });
  }

  function renderCost() {
    var price = clamp(num($('#k-price')), 0, 1000000);
    var yieldPct = clamp(num($('#k-yield')), 1, 100);
    var extra = clamp(num($('#k-extra')), 0, 200000);
    var serving = clamp(num($('#k-serving')), 20, 1000);
    var target = clamp(num($('#k-target')), 1, 95);

    var realPerKg = price / (yieldPct / 100);
    var per100 = realPerKg / 10;
    var meatCost = realPerKg * serving / 1000;
    var totalCost = meatCost + extra;

    var recPrice = roundUp(totalCost / (target / 100), 100);
    var margin = recPrice - totalCost;
    var marginPct = recPrice > 0 ? margin / recPrice * 100 : 0;

    var totalEl = $('#k-total');
    var subEl = $('#k-sub');

    if (price <= 0) {
      totalEl.innerHTML = '0<small>원</small>';
      subEl.textContent = '원육 매입 단가를 입력해 주세요.';
      $('#k-per100').textContent = '0원';
      $('#k-perkg').textContent = '0원';
      $('#k-price-rec').textContent = '0원';
      $('#k-margin').textContent = '0원';
      $('#k-yield-info').innerHTML = '<li class="empty">—</li>';
      $('#k-sim').innerHTML = '<tr><td colspan="5" class="empty-cell">—</td></tr>';
      $('#k-rec-line').textContent = '—';
      $('#k-copy').disabled = true;
      costReady = false;
      costText = '';
      return;
    }

    totalEl.innerHTML = won(totalCost).replace('원', '') + '<small>원</small>';
    subEl.textContent = '1인분 ' + gram(serving) + ' 기준 · 고기 ' + won(meatCost) + ' + 부자재 ' + won(extra);

    $('#k-per100').textContent = won(per100);
    $('#k-perkg').textContent = won(realPerKg);
    $('#k-price-rec').textContent = won(recPrice);
    $('#k-margin').textContent = won(margin) + ' (' + marginPct.toFixed(1) + '%)';

    var yieldGram = yieldPct * 10;
    var lossGram = 1000 - yieldGram;
    var lossWon = price * (1 - yieldPct / 100);

    $('#k-yield-info').innerHTML = [
      { l: '원육 1kg 실사용량', v: gram(yieldGram) },
      { l: '로스량', v: gram(lossGram) },
      { l: '로스 손실액', v: won(lossWon) },
      { l: '실사용 1kg당 원가', v: won(realPerKg) },
      { l: '1인분 고기 원가', v: won(meatCost) }
    ].map(function (r) {
      return '<li><span class="s-label">' + r.l + '</span><span class="s-val">' + r.v + '</span></li>';
    }).join('');

    var rates = [30, 35, 40, 45];
    if (rates.indexOf(target) === -1) rates.push(target);
    rates.sort(function (a, b) { return a - b; });

    $('#k-sim').innerHTML = rates.map(function (r) {
      var p = roundUp(totalCost / (r / 100), 100);
      var m = p - totalCost;
      var mp = p > 0 ? m / p * 100 : 0;
      return '<tr class="' + (Math.abs(r - target) < 0.01 ? 'is-target' : '') + '">' +
        '<td>' + r + '%</td>' +
        '<td>' + won(p) + '</td>' +
        '<td>' + won(totalCost) + '</td>' +
        '<td>' + won(m) + '</td>' +
        '<td>' + mp.toFixed(1) + '%</td>' +
        '</tr>';
    }).join('');

    $('#k-rec-line').innerHTML = '목표 원가율 <strong>' + target + '%</strong>라면 1인분 ' + gram(serving) +
      '을 <strong>' + won(recPrice) + '</strong>에 판매하세요. 1인분 원가 ' + won(totalCost) +
      ', 마진 <strong>' + won(margin) + '</strong>(' + marginPct.toFixed(1) + '%)입니다.';

    costText = [
      '📊 정육 수율·원가 계산',
      '원육 ' + won(price) + '/kg · 수율 ' + yieldPct + '% · 1인분 ' + gram(serving),
      '실사용 1kg당 ' + won(realPerKg) + ' / 100g당 ' + won(per100),
      '1인분 원가: ' + won(totalCost) + ' (고기 ' + won(meatCost) + ' + 부자재 ' + won(extra) + ')',
      '목표 원가율 ' + target + '% → 권장 판매가 ' + won(recPrice) + ', 마진 ' + won(margin) + ' (' + marginPct.toFixed(1) + '%)',
      '※ 로스 반영 실사용 원가 기준'
    ].join('\n');

    costReady = true;
    $('#k-copy').disabled = false;
  }

  if (costForm) {
    costForm.addEventListener('input', renderCost);
    costForm.addEventListener('change', renderCost);
  }

  // 수율 ↔ 로스율 연동 (입력 중에는 다른 칸만 갱신해 타이핑을 방해하지 않는다)
  var yEl = $('#k-yield');
  var lEl = $('#k-loss');
  function syncYieldInputs(source) {
    var y = clamp(num(yEl), 1, 100);
    var loss = Math.round((100 - y) * 10) / 10;
    if (source !== 'loss') lEl.value = loss;
    syncChips('#k-yield-presets', 'data-yield', Math.round(y * 10) / 10);
  }
  yEl.addEventListener('input', function () { syncYieldInputs('yield'); renderCost(); });
  lEl.addEventListener('input', function () {
    var loss = clamp(num(lEl), 0, 99);
    yEl.value = Math.round((100 - loss) * 10) / 10;
    syncChips('#k-yield-presets', 'data-yield', Math.round((100 - loss) * 10) / 10);
    renderCost();
  });
  yEl.addEventListener('blur', function () { yEl.value = clamp(num(yEl), 1, 100); syncYieldInputs('yield'); renderCost(); });
  lEl.addEventListener('blur', function () { lEl.value = clamp(num(lEl), 0, 99); renderCost(); });

  function setYieldFrom(y) {
    var fixed = Math.round(clamp(y, 1, 100) * 10) / 10;
    yEl.value = fixed;
    lEl.value = Math.round((100 - fixed) * 10) / 10;
    syncChips('#k-yield-presets', 'data-yield', fixed);
  }

  $$('#k-yield-presets .chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var v = chip.getAttribute('data-yield');
      if (v === 'custom') {
        $$('#k-yield-presets .chip').forEach(function (c) { c.classList.remove('is-active'); });
        chip.classList.add('is-active');
        yEl.focus();
        yEl.select();
        return;
      }
      setYieldFrom(parseFloat(v));
      renderCost();
    });
  });

  $$('#k-serving-presets .chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var v = parseFloat(chip.getAttribute('data-serving'));
      $('#k-serving').value = v;
      syncChips('#k-serving-presets', 'data-serving', v);
      renderCost();
    });
  });

  $$('#k-target-presets .chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var v = parseFloat(chip.getAttribute('data-target'));
      $('#k-target').value = v;
      syncChips('#k-target-presets', 'data-target', v);
      renderCost();
    });
  });

  $('#k-serving').addEventListener('input', function () {
    syncChips('#k-serving-presets', 'data-serving', num($('#k-serving')));
  });
  $('#k-target').addEventListener('input', function () {
    syncChips('#k-target-presets', 'data-target', num($('#k-target')));
  });

  var kCopyBtn = $('#k-copy');
  if (kCopyBtn) {
    kCopyBtn.addEventListener('click', function () {
      if (!costReady || !costText) return;
      copyText(costText).then(function (ok) { flash(kCopyBtn, $('#k-copied'), ok, '계산 결과를 복사했습니다.'); });
    });
  }

  /* ---------------- 첫 렌더 ---------------- */
  renderCamping();
  renderCost();

  // 폼 자동완성·복원 후 값이 바뀌는 경우 대비
  window.addEventListener('pageshow', function () { renderCamping(); renderCost(); });
})();
