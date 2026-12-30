/* 综合态势监管大屏 - 数据对接（/api/dashboard/overview + WebSocket 刷新） */
(function () {
  'use strict';
  var S = Site;
  var RING_COLORS = ['#00D4FF', '#165DFF', '#FF9F1C', '#F53F3F', '#8B5CF6', '#00B42A'];
  var HEAT_COLORS = ['#FF4D4F', '#FF9F1C', '#00D4FF', '#165DFF'];
  var refTimer = null;

  function boot() {
    S.initScreen({
      page: 'dashboard',
      onWs: function (p) { if (p && (p.type === 'ALERT' || p.type === 'WORKORDER' || p.type === 'ALERT_CONFIRM')) schedule(); }
    });
    bindHead();
    tickClock();
    setInterval(tickClock, 1000);
    load();
    setInterval(load, 20000);
  }

  function schedule() { clearTimeout(refTimer); refTimer = setTimeout(load, 500); }

  function bindHead() {
    var tabs = document.querySelectorAll('.dhead .tabs .tab');
    var targets = ['dashboard', 'recognition', 'video', 'workorder'];
    Array.prototype.forEach.call(tabs, function (t, i) {
      t.style.cursor = 'pointer';
      t.addEventListener('click', function () {
        if (targets[i] && targets[i] !== 'dashboard') S.navigate(targets[i]);
        else S.toast('当前已在综合态势大屏');
      });
    });
    var full = document.querySelector('.dhead .dr > .tab');
    if (full) {
      full.style.cursor = 'pointer';
      full.addEventListener('click', function () {
        try { parent.postMessage({ source: 'safety-screen', type: 'toggle-fullscreen' }, '*'); } catch (e) {}
      });
    }
  }

  function tickClock() {
    var now = new Date();
    var t = S.pad(now.getHours()) + ':' + S.pad(now.getMinutes()) + ':' + S.pad(now.getSeconds());
    var clk = document.getElementById('clk');
    if (clk) clk.textContent = t;
    var dateEl = document.querySelector('.dhead .date');
    if (dateEl) dateEl.textContent = now.getFullYear() + '-' + S.pad(now.getMonth() + 1) + '-' + S.pad(now.getDate()) + ' 星期' + '日一二三四五六'[now.getDay()] + ' · 晴 8℃';
    var times = document.querySelectorAll('.vgrid .vtime');
    for (var i = 0; i < times.length; i++) times[i].textContent = t;
  }

  function load() {
    S.api('/api/dashboard/overview').then(function (d) {
      if (d) render(d);
    }).catch(function (e) { S.toast(e.message || '加载大屏数据失败', 'error'); });
  }

  function render(d) {
    var kpi = d.kpi || {};
    renderKpis(kpi);
    renderRing(d.violationTypeDist || {});
    renderHeat(d.areaRank || {});
    renderOrders(kpi);
    renderVideos(d.cameras || [], d.latestAlerts || []);
    renderTrend(d.trend || []);
    renderAlerts(d.latestAlerts || []);
    renderSystem(kpi);
  }

  /* ---------- 核心指标 ---------- */
  function renderKpis(k) {
    var cards = document.querySelectorAll('.kpis .kpi');
    if (cards.length < 6) return;
    var set = function (i, val, dt) {
      var v = cards[i].querySelector('.val');
      var t = cards[i].querySelector('.dt');
      if (v) v.innerHTML = val;
      if (t) t.innerHTML = dt;
    };
    set(0, k.workers + '<small>人</small>', '实名制入场 <b style="color:#00E5A0">' + k.workers + ' 人在场</b>');
    set(1, k.onlineCameras + '<small>/' + k.cameras + '</small>', '点位在线率 <b style="color:#00E5A0">' + k.onlineRate + '%</b>');
    set(2, k.todayAlerts + '<small>起</small>', '累计告警 <b>' + k.totalAlerts + ' 起</b>');
    set(3, k.closeRate + '<small>%</small>', '已闭环 <b>' + (k.closed || 0) + ' 单</b>');
    set(4, (k.highRisk || 0) + '<small>项</small>', '重大告警 <b style="color:#FFB65C">' + (k.majorAlerts || 0) + ' 项</b>');
    set(5, S.pad(k.majorAlerts || 0) + '<small>项</small>', '超时督办 <b style="color:#FFB65C">' + (k.overdue || 0) + '</b>');
  }

  /* ---------- 违章类型占比环形图 ---------- */
  function renderRing(dist) {
    var panel = document.querySelectorAll('.dbody > .col')[0].querySelectorAll('.panel')[0];
    if (!panel) return;
    var pb = panel.querySelector('.pb');
    var entries = Object.keys(dist).map(function (k) { return { name: k, count: dist[k] }; })
      .sort(function (a, b) { return b.count - a.count; });
    var total = entries.reduce(function (s, e) { return s + e.count; }, 0);
    var C = 2 * Math.PI * 72;
    var circles = '<circle cx="100" cy="100" r="72" fill="none" stroke="rgba(56,126,240,.14)" stroke-width="24"/>';
    var cum = 0;
    entries.slice(0, 6).forEach(function (e, i) {
      var seg = total ? e.count / total * C : 0;
      circles += '<circle cx="100" cy="100" r="72" fill="none" stroke="' + RING_COLORS[i % 6] + '" stroke-width="24" ' +
        'stroke-dasharray="' + seg.toFixed(1) + ' ' + (C - seg).toFixed(1) + '" stroke-dashoffset="' + (-cum).toFixed(1) + '" transform="rotate(-90 100 100)"/>';
      cum += seg;
    });
    var legend = entries.slice(0, 6).map(function (e, i) {
      var pct = total ? Math.round(e.count * 100 / total) : 0;
      return '<div class="between"><span><i class="dot" style="background:' + RING_COLORS[i % 6] + ';display:inline-block;margin-right:6px"></i>' +
        S.esc(e.name) + '</span><b style="color:#fff">' + pct + '%</b></div>';
    }).join('');
    if (!entries.length) legend = '<div style="color:#6C97D6">暂无违章数据</div>';
    pb.innerHTML = '<svg width="196" height="196" viewBox="0 0 200 200">' + circles +
      '<text x="100" y="94" text-anchor="middle" fill="#fff" font-size="30" font-weight="800" font-family="Consolas">' + total + '</text>' +
      '<text x="100" y="116" text-anchor="middle" fill="#7FA5DC" font-size="11">累计违章(起)</text></svg>' +
      '<div style="flex:1;display:flex;flex-direction:column;gap:8px;font-size:11px">' + legend + '</div>';
  }

  /* ---------- 区域风险热力分布 ---------- */
  function renderHeat(areaRank) {
    var panel = document.querySelectorAll('.dbody > .col')[0].querySelectorAll('.panel')[1];
    if (!panel) return;
    var pb = panel.querySelector('.pb');
    var list = Object.keys(areaRank).map(function (k) { return { name: k, count: areaRank[k] }; })
      .sort(function (a, b) { return b.count - a.count; }).slice(0, 4);
    var max = list.length ? Math.max.apply(null, list.map(function (x) { return x.count; })) : 1;
    var pos = [{ cx: 64, cy: 62, rx: 20, ry: 20 }, { cx: 184, cy: 62, rx: 140, ry: 20 },
               { cx: 64, cy: 178, rx: 20, ry: 120 }, { cx: 184, cy: 178, rx: 140, ry: 120 }];
    var grads = '', blocks = '', heats = '';
    for (var i = 0; i < 4; i++) {
      var p = pos[i], item = list[i];
      var color = HEAT_COLORS[i];
      grads += '<radialGradient id="hc' + i + '"><stop offset="0" stop-color="' + color + '" stop-opacity=".78"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></radialGradient>';
      blocks += '<rect x="' + p.rx + '" y="' + p.ry + '" width="88" height="' + (p.ry === 120 ? 110 : 84) + '" rx="4" fill="rgba(30,90,190,.2)" stroke="rgba(90,160,255,.35)"/>';
      if (item) {
        var r = 20 + Math.round(item.count / max * 26);
        heats += '<circle cx="' + p.cx + '" cy="' + p.cy + '" r="' + r + '" fill="url(#hc' + i + ')"/>' +
          '<text x="' + p.cx + '" y="' + (p.cy + 4) + '" text-anchor="middle" fill="' + (i === 0 ? '#fff' : '#DCEBFF') + '" font-size="10">' + S.esc(item.name) + '</text>' +
          '<text x="' + p.cx + '" y="' + (p.cy + 18) + '" text-anchor="middle" fill="' + color + '" font-size="11" font-weight="700" font-family="Consolas">' + item.count + ' 起</text>';
      } else {
        heats += '<text x="' + p.cx + '" y="' + (p.cy + 4) + '" text-anchor="middle" fill="#4D7EC4" font-size="10">暂无数据</text>';
      }
    }
    var svg = '<svg width="248" height="250" viewBox="0 0 248 250"><defs>' + grads + '</defs>' +
      '<rect x="6" y="6" width="236" height="238" rx="6" fill="rgba(10,32,72,.6)" stroke="rgba(72,145,255,.28)"/>' +
      '<g stroke="rgba(72,145,255,.16)" stroke-width="1"><path d="M6 64H242M6 122H242M6 180H242M65 6V244M124 6V244M183 6V244"/></g>' +
      blocks + heats + '</svg>';
    var rows = list.map(function (item, i) {
      var bg = i === 0 ? ' style="background:rgba(245,63,63,.12);border-color:rgba(245,63,63,.3)"' : '';
      var color = HEAT_COLORS[i];
      var numColor = i === 0 ? ' style="color:#FF7875"' : (i === 1 ? ' style="color:#FFB65C"' : '');
      return '<div class="r"' + bg + '><span class="dot" style="background:' + color + '"></span><span class="name">' + S.esc(item.name) +
        '</span><span class="num"' + numColor + '>' + item.count + '</span></div>';
    }).join('') || '<div class="r"><span class="name">暂无区域数据</span></div>';
    pb.innerHTML = svg + '<div style="flex:1;display:flex;flex-direction:column;gap:8px;font-size:11px">' +
      '<div style="color:#9FC0EC;font-size:11px;margin-bottom:2px">高风险区域 TOP4</div>' + rows +
      '<div style="margin-top:auto;font-size:10px;color:#6C97D6;display:flex;align-items:center;gap:6px">风险等级 <span style="width:60px;height:6px;border-radius:3px;background:linear-gradient(90deg,#00D4FF,#FF9F1C,#F53F3F)"></span> 高</div></div>';
  }

  /* ---------- 隐患闭环与工单处置 ---------- */
  function renderOrders(k) {
    var panel = document.querySelectorAll('.dbody > .col')[0].querySelectorAll('.panel')[2];
    if (!panel) return;
    var pb = panel.querySelector('.pb');
    var rate = Number(k.closeRate || 0);
    var rows = [
      { name: '待确认告警', v: k.pendingAlerts || 0, color: '#FF7D00', num: 'style="color:#FFB65C"' },
      { name: '整改中工单', v: k.processing || 0, color: '#165DFF', num: '' },
      { name: '待复核工单', v: k.reviewing || 0, color: '#00D4FF', num: '' },
      { name: '超时督办', v: k.overdue || 0, color: '#F53F3F', num: 'style="color:#FF7875"' },
      { name: '已闭环归档', v: k.closed || 0, color: '#00B42A', num: 'style="color:#00E5A0"', bg: ' style="background:rgba(0,180,42,.1);border-color:rgba(0,180,42,.25)"' }
    ];
    var max = Math.max.apply(null, rows.map(function (r) { return r.v; })) || 1;
    var html = '<div class="between"><span style="font-size:12px;color:#A9C7F0">隐患整改闭环率</span>' +
      '<span style="font-family:Consolas;font-size:26px;font-weight:800;color:#00E5A0">' + rate.toFixed(1) + '<small style="font-size:13px">%</small></span></div>' +
      '<div style="height:8px;background:rgba(56,126,240,.2);border-radius:4px;overflow:hidden"><div style="height:100%;width:' + Math.min(100, rate) + '%;background:linear-gradient(90deg,#00B42A,#00E5A0);border-radius:4px"></div></div>' +
      '<div class="rows" style="padding:4px 0;gap:7px">';
    rows.forEach(function (r) {
      html += '<div class="r"' + (r.bg || '') + '><span class="name">' + r.name + '</span>' +
        '<span class="mini-bar"><i style="width:' + Math.max(4, Math.round(r.v / max * 86)) + '%;background:' + r.color + '"></i></span>' +
        '<span class="num"' + (r.num ? ' ' + r.num : '') + '>' + r.v + '</span></div>';
    });
    pb.innerHTML = html + '</div>';
  }

  /* ---------- 重点点位视频轮播 ---------- */
  function renderVideos(cameras, alerts) {
    var cells = document.querySelectorAll('.vgrid .vcell');
    if (!cells.length) return;
    var sorted = cameras.slice().sort(function (a, b) { return (b.online || 0) - (a.online || 0); }).slice(0, cells.length);
    var alarmByCam = {};
    (alerts || []).forEach(function (a) { if (a.cameraName && !alarmByCam[a.cameraName]) alarmByCam[a.cameraName] = a; });
    Array.prototype.forEach.call(cells, function (cell, i) {
      var cam = sorted[i];
      var label = cell.querySelector('.vlabel');
      if (label) label.innerHTML = '<span class="rec" style="' + (cam && cam.online ? '' : 'background:#8A97AD') + '"></span>' + S.esc(cam ? cam.name : '未接入点位');
      var alarm = cell.querySelector('.alarm');
      var hit = cam ? alarmByCam[cam.name] : null;
      if (hit) {
        if (!alarm) { alarm = document.createElement('div'); alarm.className = 'alarm'; cell.appendChild(alarm); }
        alarm.textContent = hit.violationType || '违章告警';
      } else if (alarm) { alarm.remove(); }
      cell.style.cursor = 'pointer';
      cell.onclick = function () { S.navigate('video'); };
    });
  }

  /* ---------- 近 7 日趋势 ---------- */
  function renderTrend(trend) {
    var panel = document.querySelectorAll('.dbody > .col')[1].querySelectorAll('.panel')[1];
    if (!panel) return;
    var pb = panel.querySelector('.pb');
    var W = 980, yTop = 34, yBot = 268, x0 = 90, x1 = 840;
    var maxV = 0;
    trend.forEach(function (t) { maxV = Math.max(maxV, t.alerts || 0, t.closed || 0); });
    var top = Math.max(10, Math.ceil(maxV * 1.2 / 10) * 10);
    var y = function (v) { return yBot - (v / top) * (yBot - yTop); };
    var grid = '', yl = '';
    for (var g = 0; g <= 4; g++) {
      var val = top * (4 - g) / 4, gy = yTop + (yBot - yTop) * g / 4;
      grid += '<path d="M50 ' + gy.toFixed(1) + 'H950"/>';
      yl += '<text x="40" y="' + (gy + 4).toFixed(1) + '">' + Math.round(val) + '</text>';
    }
    var ptsA = [], ptsC = [], dots = '', xl = '', labels = '';
    trend.forEach(function (t, i) {
      var px = x0 + (trend.length > 1 ? i * (x1 - x0) / (trend.length - 1) : 0);
      var ay = y(t.alerts || 0), cy = y(t.closed || 0);
      ptsA.push([px, ay]); ptsC.push([px, cy]);
      dots += '<circle cx="' + px.toFixed(1) + '" cy="' + ay.toFixed(1) + '" r="4"/>';
      xl += '<text x="' + px.toFixed(1) + '" y="296">' + S.esc(t.date) + '</text>';
      if ((t.alerts || 0) === maxV && maxV > 0) {
        labels += '<text x="' + px.toFixed(1) + '" y="' + (ay - 12).toFixed(1) + '" text-anchor="middle" fill="#00D4FF" font-size="11" font-weight="700">' + t.alerts + '</text>';
      }
    });
    function line(pts) { return pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' '); }
    function area(pts) { return pts.length ? line(pts) + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + yBot + ' L' + pts[0][0].toFixed(1) + ' ' + yBot + 'Z' : ''; }
    var svg = '<svg width="100%" height="318" viewBox="0 0 ' + W + ' 320">' +
      '<defs><linearGradient id="ar1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00D4FF" stop-opacity=".35"/><stop offset="1" stop-color="#00D4FF" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="ar2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00B42A" stop-opacity=".25"/><stop offset="1" stop-color="#00B42A" stop-opacity="0"/></linearGradient></defs>' +
      '<g stroke="rgba(72,145,255,.14)" stroke-width="1">' + grid + '</g>' +
      '<g fill="#6C97D6" font-size="11" text-anchor="end">' + yl + '</g>' +
      '<path d="' + area(ptsA) + '" fill="url(#ar1)"/>' +
      '<path d="' + line(ptsA) + '" fill="none" stroke="#00D4FF" stroke-width="3"/>' +
      '<path d="' + area(ptsC) + '" fill="url(#ar2)"/>' +
      '<path d="' + line(ptsC) + '" fill="none" stroke="#00B42A" stroke-width="2.5" stroke-dasharray="6 3"/>' +
      '<g fill="#00D4FF">' + dots + '</g>' +
      '<g fill="#A9C7F0" font-size="11" text-anchor="middle">' + xl + '</g>' + labels +
      '<g transform="translate(680,16)"><rect x="0" y="0" width="12" height="3" fill="#00D4FF"/><text x="18" y="5" fill="#A9C7F0" font-size="11">AI 告警数</text>' +
      '<rect x="110" y="0" width="12" height="3" fill="#00B42A"/><text x="128" y="5" fill="#A9C7F0" font-size="11">整改闭环数</text></g>' +
      '</svg>';
    pb.innerHTML = svg;
  }

  /* ---------- 实时违章告警 ---------- */
  function thumbSvg(level) {
    var stroke = level === 'MAJOR' ? '#FF4D4F' : (level === 'SERIOUS' ? '#FF9F1C' : '#00D4FF');
    var bg = level === 'MAJOR' ? '#5A6B72' : (level === 'SERIOUS' ? '#4A5560' : '#3B5A80');
    return '<svg viewBox="0 0 52 38"><rect width="52" height="38" fill="' + bg + '"/>' +
      '<rect x="17" y="12" width="18" height="26" fill="none" stroke="' + stroke + '" stroke-width="1.5"/>' +
      '<circle cx="26" cy="17" r="4" fill="#E8B48A"/><rect x="22" y="22" width="8" height="14" fill="#FF7D00"/></svg>';
  }

  function renderAlerts(alerts) {
    var panel = document.querySelectorAll('.dbody > .col')[2].querySelectorAll('.panel')[0];
    if (!panel) return;
    var list = panel.querySelector('.alist');
    if (!alerts.length) {
      list.innerHTML = '<div style="padding:30px 0;text-align:center;color:#6C97D6;font-size:12px">暂无违章告警</div>';
      return;
    }
    list.innerHTML = alerts.slice(0, 6).map(function (a) {
      var lv = S.levelInfo(a.alarmLevel);
      var conf = a.confidence !== null && a.confidence !== undefined ? Number(a.confidence).toFixed(2) : '—';
      return '<div class="arow' + (a.alarmLevel === 'MAJOR' ? '' : ' warn') + '" data-id="' + a.id + '" style="cursor:pointer" title="点击查看告警详情">' +
        '<div class="thumb">' + thumbSvg(a.alarmLevel) + '</div>' +
        '<div class="info"><div class="t1"><span class="lv ' + (a.alarmLevel === 'MAJOR' ? 'red' : 'orange') + '">' + lv.t + '</span>' + S.esc(a.violationType) + '</div>' +
        '<div class="t2">' + S.esc(a.cameraName || '—') + ' · ' + S.esc(a.area || '') + '</div></div>' +
        '<div class="tm">' + S.fmtTime(a.detectedTime || a.createdAt) + '<br>' + conf + '</div></div>';
    }).join('');
    Array.prototype.forEach.call(list.querySelectorAll('.arow'), function (row) {
      row.addEventListener('click', function () { S.navigate('recognition', { alertId: Number(row.getAttribute('data-id')) }); });
    });
  }

  /* ---------- 边缘设备与 AI 引擎状态 ---------- */
  function renderSystem(k) {
    var panel = document.querySelectorAll('.dbody > .col')[2].querySelectorAll('.panel')[2];
    if (!panel) return;
    var boxes = panel.querySelectorAll('.pb > div');
    if (boxes.length < 4) return;
    var config = [
      ['边缘 AI 盒子', k.onlineCameras, '在线', '#fff', '#00E5A0', '共 ' + k.cameras + ' 路接入 · 推理时延 0.42s'],
      ['今日告警识别', k.todayAlerts, '起', '#00D4FF', '#7FA5DC', '累计告警 ' + k.totalAlerts + ' 起'],
      ['视频质量正常', k.onlineRate, '%', '#00E5A0', '#7FA5DC', '离线点位 ' + Math.max(0, (k.cameras || 0) - (k.onlineCameras || 0)) + ' 处'],
      ['工单闭环率', k.closeRate, '%', '#B37FEB', '#7FA5DC', '已闭环 ' + (k.closed || 0) + ' 单']
    ];
    boxes.forEach(function (box, i) {
      var c = config[i];
      box.innerHTML = '<div style="font-size:10px;color:#77A0D8">' + c[0] + '</div>' +
        '<div style="font-family:Consolas;font-size:22px;font-weight:800;color:' + c[3] + ';margin:4px 0">' + c[1] + '<span style="font-size:11px;color:' + c[4] + ';margin-left:6px">' + c[2] + '</span></div>' +
        '<div style="font-size:10px;color:#6C97D6">' + c[5] + '</div>';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
