/* 监管统计分析 - 基于大屏总览 / 工单 / 告警真实数据聚合（类型分布、区域排名、7 日趋势、班组绩效、导出） */
(function () {
  var S = window.Site;
  var COLOR = ['#165DFF', '#00B8FF', '#00B42A', '#FF7F00', '#F53F3F', '#8B5CF6', '#00A6A6'];
  var state = { overview: null, orders: [], alerts: [], kw: '' };

  function $(id) { return document.getElementById(id); }
  function num(v) { return v === null || v === undefined ? 0 : Number(v); }
  function pct(a, b) { return b > 0 ? (a * 100 / b) : 0; }

  function boot() {
    S.initScreen({
      page: 'statistics',
      searchPlaceholder: '搜索班组 / 违章类型…',
      onSearch: function (kw) { state.kw = (kw || '').toLowerCase(); renderTeams(); },
      onWs: debounce(load, 4000)
    });
    $('btnExport').addEventListener('click', exportCsv);
    load();
    setInterval(load, 30000);
  }

  function debounce(fn, ms) { var t = null; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }

  function load() {
    Promise.all([
      S.api('/api/dashboard/overview').catch(function () { return null; }),
      S.api('/api/workorders?current=1&size=500').catch(function () { return null; }),
      S.api('/api/alerts?current=1&size=500').catch(function () { return null; })
    ]).then(function (res) {
      state.overview = res[0];
      state.orders = (res[1] && res[1].records) || [];
      state.alerts = (res[2] && res[2].records) || [];
      render();
    }).catch(function (e) { S.toast(e.message || '统计数据加载失败', 'error'); });
  }

  function render() {
    renderKpis();
    renderBars('typeBars', state.overview && state.overview.violationTypeDist, 7, ['#165DFF', '#2B7BFF', '#00B8FF', '#00A6A6', '#00B42A', '#FF7F00', '#F53F3F']);
    renderBars('areaBars', state.overview && state.overview.areaRank, 6, ['#F53F3F', '#FF7F00', '#FFB020', '#165DFF', '#00B8FF', '#8B5CF6']);
    renderTrend();
    renderTeams();
  }

  function renderKpis() {
    var k = (state.overview && state.overview.kpi) || {};
    var total = num(k.totalAlerts);
    var today = num(k.todayAlerts);
    var major = num(k.majorAlerts);
    var closed = num(k.closed);
    var rate = Number(k.closeRate || 0).toFixed(1);
    var overdue = num(k.overdue);
    $('kTotal').innerHTML = total + '<small>起</small>';
    $('kTotalSub').textContent = '累计接入告警 · 其中重大 ' + major + ' 起';
    $('kToday').innerHTML = today + '<small>起</small>';
    $('kTodaySub').textContent = '重大告警 ' + major + ' 起 · 待确认 ' + num(k.pendingAlerts) + ' 起';
    $('kRate').innerHTML = rate + '<small>%</small>';
    $('kRateSub').textContent = '已闭环 ' + closed + ' 单 · 整改中 ' + num(k.processing) + ' 单';
    $('kOver').innerHTML = overdue + '<small>单</small>';
    $('kOverSub').textContent = overdue > 0 ? '超时自动升级督办' : '暂无超时工单';

    // 平均整改时长：已闭环工单 createdAt → updatedAt
    var sum = 0, cnt = 0;
    state.orders.forEach(function (o) {
      if (o.status !== 'CLOSED') return;
      var a = S.parseDate(o.createdAt), b = S.parseDate(o.updatedAt || o.rectifyTime);
      if (!a || !b) return;
      var h = (b.getTime() - a.getTime()) / 3600000;
      if (h >= 0 && h < 720) { sum += h; cnt++; }
    });
    if (cnt > 0) {
      $('kDur').innerHTML = (sum / cnt).toFixed(1) + '<small>h</small>';
      $('kDurSub').textContent = '基于 ' + cnt + ' 单已闭环工单';
    } else {
      $('kDur').innerHTML = '—';
      $('kDurSub').textContent = '暂无已闭环工单样本';
    }
  }

  function renderBars(id, dist, topN, colors) {
    var box = $(id); if (!box) return;
    var arr = [];
    if (dist && typeof dist === 'object') {
      Object.keys(dist).forEach(function (k) { arr.push({ name: k, value: num(dist[k]) }); });
    }
    arr.sort(function (a, b) { return b.value - a.value; });
    arr = arr.slice(0, topN);
    if (!arr.length) { box.innerHTML = '<div style="color:#96A3B8;font-size:12px;text-align:center;padding:40px 0">暂无数据</div>'; return; }
    var max = arr[0].value || 1, total = 0;
    Object.keys(dist || {}).forEach(function (k) { total += num(dist[k]); });
    box.innerHTML = arr.map(function (it, i) {
      var w = Math.max(4, it.value * 100 / max);
      var p = total ? (it.value * 100 / total).toFixed(1) : '0.0';
      return '<div class="bar-row" title="' + S.esc(it.name) + '：' + it.value + ' 起（占比 ' + p + '%）">' +
        '<span class="nm">' + S.esc(it.name) + '</span>' +
        '<span class="tr"><span class="fl" style="width:' + w + '%;background:' + colors[i % colors.length] + '"></span></span>' +
        '<span class="num">' + it.value + '</span></div>';
    }).join('');
  }

  function renderTrend() {
    var svg = $('trendSvg'); if (!svg) return;
    var trend = (state.overview && state.overview.trend) || [];
    if (!trend.length) { svg.innerHTML = ''; return; }
    var W = 440, H = 196, L = 34, R = 14, T = 14, B = 26;
    var max = 1;
    trend.forEach(function (t) { max = Math.max(max, num(t.alerts), num(t.closed)); });
    max = niceMax(max);
    var iw = W - L - R, ih = H - T - B;
    var xs = function (i) { return L + (trend.length === 1 ? iw / 2 : i * iw / (trend.length - 1)); };
    var ys = function (v) { return T + ih - (num(v) * ih / max); };
    var line = function (key) { return trend.map(function (t, i) { return (i ? 'L' : 'M') + xs(i).toFixed(1) + ' ' + ys(t[key]).toFixed(1); }).join(' '); };
    var g = '';
    // 网格 + Y 轴
    for (var i = 0; i <= 4; i++) {
      var gy = T + ih * i / 4, gv = Math.round(max * (4 - i) / 4);
      g += '<line x1="' + L + '" y1="' + gy + '" x2="' + (W - R) + '" y2="' + gy + '" stroke="#EDF1F7" stroke-width="1"/>' +
        '<text x="' + (L - 6) + '" y="' + (gy + 3.5) + '" text-anchor="end" font-size="9" fill="#96A3B8">' + gv + '</text>';
    }
    // 面积
    var area = line('alerts') + ' L' + xs(trend.length - 1).toFixed(1) + ' ' + (T + ih) + ' L' + xs(0).toFixed(1) + ' ' + (T + ih) + ' Z';
    g += '<defs><linearGradient id="tg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#165DFF" stop-opacity=".26"/><stop offset="1" stop-color="#165DFF" stop-opacity="0"/></linearGradient></defs>';
    g += '<path d="' + area + '" fill="url(#tg)"/>';
    g += '<path d="' + line('closed') + '" fill="none" stroke="#00B42A" stroke-width="1.8" stroke-dasharray="4 3" stroke-linejoin="round"/>';
    g += '<path d="' + line('alerts') + '" fill="none" stroke="#165DFF" stroke-width="2.2" stroke-linejoin="round"/>';
    trend.forEach(function (t, i) {
      g += '<circle cx="' + xs(i).toFixed(1) + '" cy="' + ys(t.alerts).toFixed(1) + '" r="2.8" fill="#fff" stroke="#165DFF" stroke-width="1.8"/>' +
        '<circle cx="' + xs(i).toFixed(1) + '" cy="' + ys(t.closed).toFixed(1) + '" r="2.4" fill="#fff" stroke="#00B42A" stroke-width="1.6"/>' +
        '<text x="' + xs(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="9.5" fill="#5B6B84">' + S.esc(t.date) + '</text>';
    });
    // 峰值标注
    var peak = 0; trend.forEach(function (t, i) { if (num(t.alerts) >= num(trend[peak].alerts)) peak = i; });
    g += '<text x="' + Math.min(W - R - 2, xs(peak) + 4).toFixed(1) + '" y="' + Math.max(T + 8, ys(trend[peak].alerts) - 6).toFixed(1) + '" text-anchor="' + (peak === trend.length - 1 ? 'end' : 'start') + '" font-size="9.5" font-weight="700" fill="#165DFF">' + num(trend[peak].alerts) + '</text>';
    // 图例
    g += '<g transform="translate(' + (L + 4) + ',4)"><line x1="0" y1="4" x2="14" y2="4" stroke="#165DFF" stroke-width="2.2"/><text x="18" y="7.5" font-size="9.5" fill="#5B6B84">告警量</text>' +
      '<line x1="58" y1="4" x2="72" y2="4" stroke="#00B42A" stroke-width="1.8" stroke-dasharray="4 3"/><text x="76" y="7.5" font-size="9.5" fill="#5B6B84">闭环量</text></g>';
    svg.innerHTML = g;
  }

  function niceMax(v) {
    if (v <= 5) return 5;
    var p = Math.pow(10, Math.floor(Math.log(v) / Math.LN10));
    var n = v / p;
    var m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return m * p;
  }

  function teamStats() {
    var map = {};
    state.orders.forEach(function (o) {
      var name = o.teamName || '未分派班组';
      if (!map[name]) map[name] = { name: name, total: 0, closed: 0, doing: 0, reviewing: 0, overdue: 0, types: {} };
      var t = map[name];
      t.total++;
      if (o.status === 'CLOSED') t.closed++;
      else if (o.status === 'REVIEWING') t.reviewing++;
      else t.doing++;
      if (S.isOverdue(o)) t.overdue++;
      if (o.violationType) t.types[o.violationType] = (t.types[o.violationType] || 0) + 1;
    });
    var arr = Object.keys(map).map(function (k) {
      var t = map[k], best = '', bc = 0;
      Object.keys(t.types).forEach(function (ty) { if (t.types[ty] > bc) { bc = t.types[ty]; best = ty; } });
      t.topType = best; t.rate = pct(t.closed, t.total);
      return t;
    });
    arr.sort(function (a, b) { return b.total - a.total; });
    return arr;
  }

  function renderTeams() {
    var body = $('teamBody'); if (!body) return;
    var arr = teamStats();
    if (state.kw) {
      arr = arr.filter(function (t) { return (t.name + ' ' + t.topType).toLowerCase().indexOf(state.kw) >= 0; });
    }
    if (!arr.length) { body.innerHTML = '<tr><td colspan="8" style="text-align:center;color:#96A3B8;height:120px">暂无符合条件的班组数据</td></tr>'; return; }
    body.innerHTML = arr.map(function (t) {
      var w = Math.min(100, t.rate).toFixed(0);
      return '<tr>' +
        '<td><b>' + S.esc(t.name) + '</b></td>' +
        '<td class="mono">' + t.total + '</td>' +
        '<td class="mono" style="color:#00B42A;font-weight:700">' + t.closed + '</td>' +
        '<td class="mono">' + t.doing + '</td>' +
        '<td class="mono">' + t.reviewing + '</td>' +
        '<td class="mono" style="' + (t.overdue ? 'color:#F53F3F;font-weight:700' : '') + '">' + t.overdue + '</td>' +
        '<td><span class="rate"><span class="tr"><span class="fl" style="width:' + w + '%"></span></span><b>' + t.rate.toFixed(1) + '%</b></span></td>' +
        '<td>' + S.esc(t.topType || '—') + '</td></tr>';
    }).join('');
  }

  function exportCsv() {
    var arr = teamStats();
    var lines = ['责任班组,工单总数,已闭环,整改中,待复核,超时督办,闭环率(%),主要违章类型'];
    arr.forEach(function (t) {
      lines.push([t.name, t.total, t.closed, t.doing, t.reviewing, t.overdue, t.rate.toFixed(1), t.topType].map(S.csvCell).join(','));
    });
    S.download('监管统计分析_班组绩效_' + new Date().toISOString().slice(0, 10) + '.csv', lines.join('\r\n'), 'text/csv');
    S.toast('统计报表已导出（' + arr.length + ' 个班组）', 'ok');
  }

  boot();
})();
