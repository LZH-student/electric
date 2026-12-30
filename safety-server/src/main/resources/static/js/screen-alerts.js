/* 告警中心 - 实时告警流水（/api/alerts 列表、确认/误报、模拟推送 /api/ai/simulate、WebSocket 自动刷新） */
(function () {
  var S = window.Site;
  var state = { all: [], total: 0, level: '', status: '', time: '', kw: '', page: 1, pageSize: 9, simulating: 0 };

  function $(id) { return document.getElementById(id); }

  function boot() {
    S.initScreen({
      page: 'alerts',
      searchPlaceholder: '搜索告警编号 / 点位 / 类型…',
      onSearch: function (kw) { state.kw = (kw || '').toLowerCase(); state.page = 1; renderTable(); },
      onWs: function (payload) {
        if (state.simulating > 0) {
          state.simulating = 0;
          var t = payload && (payload.violationType || (payload.data && payload.data.violationType)) || '';
          S.toast('实时推送：收到新的违章告警' + (t ? '「' + t + '」' : ''), 'ok');
        }
        debounce(load, 1200)();
      }
    });
    bindFilter();
    $('btnSim').addEventListener('click', simulate);
    $('alertBody').addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!t) return;
      var id = t.getAttribute('data-id'), act = t.getAttribute('data-act');
      if (act === 'view') S.navigate('recognition', { alertId: id });
      else if (act === 'confirm') decide(id, 'REAL');
      else if (act === 'false') decide(id, 'FALSE_ALARM');
    });
    $('pgNum').addEventListener('click', function (e) {
      var n = e.target.getAttribute && e.target.getAttribute('data-pg');
      if (n) { state.page = Number(n); renderTable(); }
    });
    load();
    setInterval(load, 20000);
  }

  var timer = null;
  function debounce(fn, ms) { return function () { clearTimeout(timer); timer = setTimeout(fn, ms); }; }

  function bindFilter() {
    $('fLevel').addEventListener('change', function () { state.level = this.value; state.page = 1; renderTable(); });
    $('fStatus').addEventListener('change', function () { state.status = this.value; state.page = 1; renderTable(); });
    $('fTime').addEventListener('change', function () { state.time = this.value; state.page = 1; renderTable(); });
    $('btnQuery').addEventListener('click', function () { state.page = 1; renderTable(); S.toast('已按条件筛选告警流水', 'ok'); });
    $('btnReset').addEventListener('click', function () {
      state.level = state.status = state.time = state.kw = ''; state.page = 1;
      $('fLevel').value = ''; $('fStatus').value = ''; $('fTime').value = '';
      var inp = document.querySelector('.top-search input'); if (inp) inp.value = '';
      renderTable();
    });
  }

  function load() {
    return S.api('/api/alerts?current=1&size=500').then(function (d) {
      state.all = (d && d.records) || [];
      state.total = (d && d.total) || state.all.length;
      renderStats();
      renderTable();
    }).catch(function (e) { S.toast(e.message || '告警加载失败', 'error'); });
  }

  function renderStats() {
    var all = state.all, now = new Date();
    var today = 0, pending = 0, major = 0, done = 0, fake = 0;
    all.forEach(function (a) {
      var t = S.parseDate(a.detectedTime || a.createdAt);
      if (S.sameDay(t, now)) today++;
      if (a.status === 'PENDING') pending++;
      if (a.alarmLevel === 'MAJOR') major++;
      if (a.status === 'CONFIRMED' || a.status === 'TRANSFERRED') done++;
      if (a.status === 'FALSE_ALARM') fake++;
    });
    $('cToday').innerHTML = today + '<small>起</small>';
    $('cTodaySub').textContent = '累计告警 ' + state.total + ' 条';
    $('cPending').innerHTML = pending + '<small>起</small>';
    $('cMajor').innerHTML = major + '<small>起</small>';
    $('cDone').innerHTML = done + '<small>起</small>';
    $('cFalse').innerHTML = fake + '<small>起</small>';
  }

  function filtered() {
    var now = Date.now();
    return state.all.filter(function (a) {
      if (state.level && a.alarmLevel !== state.level) return false;
      if (state.status && a.status !== state.status) return false;
      if (state.time === 'today' && !S.sameDay(S.parseDate(a.detectedTime || a.createdAt), new Date())) return false;
      if (state.time === '1h') {
        var t = S.parseDate(a.detectedTime || a.createdAt);
        if (!t || now - t.getTime() > 3600000) return false;
      }
      if (state.kw) {
        var s = ((a.alertNo || '') + ' ' + (a.violationType || '') + ' ' + (a.cameraName || '') + ' ' + (a.area || '')).toLowerCase();
        if (s.indexOf(state.kw) < 0) return false;
      }
      return true;
    });
  }

  function renderTable() {
    var list = filtered();
    var pages = Math.max(1, Math.ceil(list.length / state.pageSize));
    if (state.page > pages) state.page = pages;
    var start = (state.page - 1) * state.pageSize;
    var rows = list.slice(start, start + state.pageSize);
    var body = $('alertBody');
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="8" style="text-align:center;color:#96A3B8;height:160px">暂无符合条件的告警</td></tr>';
    } else {
      body.innerHTML = rows.map(function (a) {
        var lv = S.levelInfo(a.alarmLevel), st = S.alertStatusInfo(a.status);
        var conf = a.confidence !== null && a.confidence !== undefined ? (Number(a.confidence) * 100).toFixed(1) + '%' : '—';
        var t = S.parseDate(a.detectedTime || a.createdAt);
        var tstr = S.sameDay(t, new Date()) ? S.fmtTime(a.detectedTime || a.createdAt) : S.fmtMDHM(a.detectedTime || a.createdAt);
        var ops = '<span class="link" data-act="view" data-id="' + a.id + '">查看</span>';
        if (a.status === 'PENDING') {
          ops += '<span class="link" data-act="confirm" data-id="' + a.id + '">确认</span>' +
            '<span class="link danger" data-act="false" data-id="' + a.id + '">误报</span>';
        }
        return '<tr' + (a.status === 'PENDING' ? '' : '') + '>' +
          '<td class="mono">' + tstr + '</td>' +
          '<td class="mono">' + S.esc(a.alertNo || '') + '</td>' +
          '<td><b>' + S.esc(a.violationType || '') + '</b></td>' +
          '<td>' + S.esc(a.cameraName || '—') + '</td>' +
          '<td><span class="tag ' + lv.c + '">' + lv.t + '</span></td>' +
          '<td class="mono"' + (a.alarmLevel === 'MAJOR' ? ' style="color:#F53F3F;font-weight:700"' : ' style="font-weight:700"') + '>' + conf + '</td>' +
          '<td><span class="tag ' + st.c + '">' + st.t + '</span></td>' +
          '<td>' + ops + '</td></tr>';
      }).join('');
    }
    $('pgInfo').textContent = '共 ' + list.length + ' 条' + (list.length !== state.total ? '（累计 ' + state.total + ' 条，展示最近 500 条）' : '') + ' · 当前第 ' + state.page + ' / ' + pages + ' 页';
    $('sumTip').textContent = '筛选结果 ' + list.length + ' 条 · 待确认 ' + list.filter(function (a) { return a.status === 'PENDING'; }).length + ' 条';
    renderPager(pages);
  }

  function renderPager(pages) {
    var html = '<span data-pg="' + Math.max(1, state.page - 1) + '">‹</span>';
    var start = Math.max(1, Math.min(state.page - 2, pages - 4)), end = Math.min(pages, start + 4);
    for (var i = start; i <= end; i++) html += '<span data-pg="' + i + '" class="' + (i === state.page ? 'on' : '') + '">' + i + '</span>';
    html += '<span data-pg="' + Math.min(pages, state.page + 1) + '">›</span>';
    $('pgNum').innerHTML = html;
  }

  function decide(id, result) {
    var a = null;
    state.all.forEach(function (x) { if (String(x.id) === String(id)) a = x; });
    if (a && a.status !== 'PENDING') { S.toast('该告警已处理（当前：' + S.alertStatusInfo(a.status).t + '）', 'warn'); return; }
    S.api('/api/alerts/' + id + '/confirm', {
      method: 'POST',
      body: { result: result, remark: result === 'FALSE_ALARM' ? '告警中心标注为误报' : '告警中心确认真实违章' }
    }).then(function () {
      S.toast(result === 'FALSE_ALARM' ? '已标注误报，样本回流训练库' : '已确认真实违章，工单已自动派发', 'ok');
      return load();
    }).catch(function (e) { S.toast(e.message || '操作失败', 'error'); });
  }

  function simulate() {
    var types = ['未戴安全帽', '高处未系安全带', '越界进入带电区域', '违规动火/吸烟', '未穿反光衣'];
    var type = types[Math.floor(Math.random() * types.length)];
    state.simulating = Date.now();
    $('btnSim').classList.add('loading-dim');
    S.api('/api/ai/simulate', { method: 'POST', body: { violationType: type } }).then(function () {
      S.toast('已推送模拟违章「' + type + '」，等待实时通道回推…', 'ok');
      setTimeout(function () { load(); $('btnSim').classList.remove('loading-dim'); }, 1800);
    }).catch(function (e) {
      $('btnSim').classList.remove('loading-dim');
      S.toast(e.message || '模拟推送失败', 'error');
    });
  }

  boot();
})();
