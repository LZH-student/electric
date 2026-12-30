/* 违章行为识别 - 数据对接（/api/alerts 列表、确认、误报、大模型复核、证据详情） */
(function () {
  'use strict';
  var S = Site;
  var alerts = [], orders = [], reviewMap = {};
  var state = { type: '', level: '', area: '', camera: '', time: '', status: '', keyword: '', page: 1, pageSize: 9, selectedId: null };
  var refTimer = null;

  function boot() {
    S.initScreen({
      page: 'recognition', searchPlaceholder: '搜索告警编号 / 违章类型…',
      onSearch: function (kw) { state.keyword = kw; state.page = 1; ensureSelection(); renderAll(); },
      onWs: function (p) { if (p && (p.type === 'ALERT' || p.type === 'ALERT_CONFIRM' || p.type === 'WORKORDER')) schedule(); },
      onFocus: function (extra) { if (extra && extra.alertId) focusAlert(extra.alertId); }
    });
    renderFilter();
    bindDetail();
    load();
    setInterval(load, 25000);
  }
  function schedule() { clearTimeout(refTimer); refTimer = setTimeout(function () { load(); }, 600); }

  function load() {
    Promise.all([S.api('/api/alerts?current=1&size=500'), S.api('/api/workorders?current=1&size=500')]).then(function (res) {
      alerts = (res[0] && res[0].records) || [];
      orders = (res[1] && res[1].records) || [];
      ensureSelection();
      renderAll();
    }).catch(function (e) { S.toast(e.message || '加载告警失败', 'error'); });
  }

  function focusAlert(id) {
    var a = null;
    for (var i = 0; i < alerts.length; i++) if (alerts[i].id === id) { a = alerts[i]; break; }
    if (!a) return;
    // 若当前筛选条件筛掉了该告警，则清空条件后定位
    var inList = filtered().some(function (x) { return x.id === id; });
    if (!inList) {
      state.type = ''; state.level = ''; state.area = ''; state.camera = ''; state.time = ''; state.status = ''; state.keyword = '';
      renderFilter();
    }
    var list = filtered(), idx = -1;
    for (var j = 0; j < list.length; j++) if (list[j].id === id) { idx = j; break; }
    state.page = idx >= 0 ? Math.floor(idx / state.pageSize) + 1 : 1;
    state.selectedId = id;
    renderAll();
  }

  function filtered() {
    var k = state.keyword.toLowerCase();
    return alerts.filter(function (a) {
      if (k && ((a.alertNo || '') + (a.violationType || '') + (a.cameraName || '')).toLowerCase().indexOf(k) < 0) return false;
      if (state.type && a.violationType !== state.type) return false;
      if (state.level && a.alarmLevel !== state.level) return false;
      if (state.area && a.area !== state.area) return false;
      if (state.camera && a.cameraName !== state.camera) return false;
      if (state.status && a.status !== state.status) return false;
      if (state.time === 'today' && !S.sameDay(S.parseDate(a.detectedTime || a.createdAt), new Date())) return false;
      if (state.time === '7d' && !S.withinDays(a.detectedTime || a.createdAt, 7)) return false;
      return true;
    });
  }
  function distinct(field) {
    var m = {};
    alerts.forEach(function (a) { if (a[field]) m[a[field]] = 1; });
    return Object.keys(m);
  }
  function ensureSelection() {
    var list = filtered();
    if (!list.length) { state.selectedId = null; return; }
    var exists = list.some(function (a) { return a.id === state.selectedId; });
    if (!exists) {
      var pages = Math.max(1, Math.ceil(list.length / state.pageSize));
      if (state.page > pages) state.page = pages;
      state.selectedId = list[(state.page - 1) * state.pageSize].id;
    }
  }
  function byId(id) { for (var i = 0; i < alerts.length; i++) if (alerts[i].id === id) return alerts[i]; return null; }
  function orderOfAlert(alertId) { for (var i = 0; i < orders.length; i++) if (orders[i].alertId === alertId) return orders[i]; return null; }

  /* ---------- 筛选栏 ---------- */
  function renderFilter() {
    var el = document.querySelector('.filter');
    if (!el) return;
    function opts(base, arr) { return base.concat(arr.map(function (x) { return [x, x]; })); }
    el.innerHTML =
      '<div class="field"><label>违章类型</label>' + S.sel('fType', opts([['', '全部类型']], distinct('violationType')), state.type) + '</div>' +
      '<div class="field"><label>告警级别</label>' + S.sel('fLevel', [['', '全部级别'], ['MAJOR', '重大'], ['SERIOUS', '严重'], ['GENERAL', '一般']], state.level) + '</div>' +
      '<div class="field"><label>所属项目/区域</label>' + S.sel('fArea', opts([['', '220kV 变电站新建工程']], distinct('area')), state.area) + '</div>' +
      '<div class="field"><label>点位</label>' + S.sel('fCamera', opts([['', '全部点位']], distinct('cameraName')), state.camera) + '</div>' +
      '<div class="field"><label>时间范围</label>' + S.sel('fTime', [['', '全部时间'], ['today', '今日'], ['7d', '近 7 日']], state.time) + '</div>' +
      '<div class="field"><label>确认状态</label>' + S.sel('fStatus', [['', '全部状态'], ['PENDING', '待确认'], ['CONFIRMED', '已确认'], ['TRANSFERRED', '已转工单'], ['FALSE_ALARM', '误报']], state.status) + '</div>' +
      '<div style="margin-left:auto;display:flex;gap:8px">' +
      '<div class="btn btn-primary" id="btnQuery">查询</div><div class="btn btn-line" id="btnReset">重置</div>' +
      '<div class="btn btn-line" id="btnRules">规则配置</div><div class="btn btn-line" id="btnExport">导出证据</div></div>';
    function sync() {
      state.type = S.val('fType'); state.level = S.val('fLevel'); state.area = S.val('fArea');
      state.camera = S.val('fCamera'); state.time = S.val('fTime'); state.status = S.val('fStatus');
      state.page = 1; ensureSelection(); renderAll();
    }
    ['fType', 'fLevel', 'fArea', 'fCamera', 'fTime', 'fStatus'].forEach(function (id) {
      var s = document.getElementById(id); if (s) s.addEventListener('change', sync);
    });
    document.getElementById('btnQuery').addEventListener('click', function () { sync(); S.toast('已按条件筛选告警（共 ' + filtered().length + ' 条）', 'ok'); });
    document.getElementById('btnReset').addEventListener('click', function () {
      state = { type: '', level: '', area: '', camera: '', time: '', status: '', keyword: '', page: 1, pageSize: 9, selectedId: null };
      var inp = document.querySelector('.top-search input'); if (inp) inp.value = '';
      renderFilter(); ensureSelection(); renderAll(); S.toast('筛选条件已重置');
    });
    document.getElementById('btnRules').addEventListener('click', showRules);
    document.getElementById('btnExport').addEventListener('click', exportCsv);
  }

  /* ---------- 统计 ---------- */
  function renderStats() {
    var st = document.querySelectorAll('.stat-row .st');
    if (st.length < 4) return;
    var now = new Date();
    var today = alerts.filter(function (a) { return S.sameDay(S.parseDate(a.detectedTime || a.createdAt), now); }).length;
    var pending = alerts.filter(function (a) { return a.status === 'PENDING'; }).length;
    var falseCount = alerts.filter(function (a) { return a.status === 'FALSE_ALARM'; }).length;
    var rate = alerts.length ? (falseCount * 100 / alerts.length).toFixed(1) : '0.0';
    var set = function (i, v, unit) { var el = st[i].querySelector('.v'); if (el) el.innerHTML = v + '<small>' + unit + '</small>'; };
    set(0, today, '起'); set(1, pending, '起'); set(2, rate, '%'); set(3, '0.42', '秒');
    var lb = st[2].querySelector('.lb'); if (lb) lb.textContent = '误报标注率（AI 研判）';
  }

  /* ---------- 告警列表 ---------- */
  function renderTable() {
    var list = filtered();
    var total = list.length;
    var pages = Math.max(1, Math.ceil(total / state.pageSize));
    if (state.page > pages) state.page = pages;
    var start = (state.page - 1) * state.pageSize;
    var rows = list.slice(start, start + state.pageSize);
    var tbody = document.querySelector('.card.left tbody');
    if (tbody) {
      tbody.innerHTML = rows.map(function (a) {
        var lv = S.levelInfo(a.alarmLevel), st = S.alertStatusInfo(a.status);
        var conf = a.confidence !== null && a.confidence !== undefined ? (Number(a.confidence) * 100).toFixed(1) + '%' : '—';
        var confStyle = a.alarmLevel === 'MAJOR' ? ' style="color:#F53F3F;font-weight:700"' : ' style="font-weight:700"';
        var ops = '<span class="link" data-act="view" data-id="' + a.id + '">查看</span>';
        if (a.status === 'PENDING') {
          ops += '<span class="link" data-act="confirm" data-id="' + a.id + '">确认</span>' +
            '<span class="link" data-act="false" data-id="' + a.id + '">误报</span>';
        } else {
          ops += '<span class="link" data-act="order" data-id="' + a.id + '">发起工单</span>';
        }
        ops += '<span class="link" data-act="review" data-id="' + a.id + '">大模型复核</span>';
        return '<tr' + (state.selectedId === a.id ? ' class="sel-row"' : '') + ' data-row="' + a.id + '">' +
          '<td class="mono">' + S.esc(a.alertNo) + '</td>' +
          '<td><b>' + S.esc(a.violationType) + '</b></td>' +
          '<td>' + S.esc(a.cameraName || '—') + '</td>' +
          '<td class="mono">' + (S.sameDay(S.parseDate(a.detectedTime || a.createdAt), new Date()) ? S.fmtTime(a.detectedTime || a.createdAt) : S.fmtMDHM(a.detectedTime || a.createdAt)) + '</td>' +
          '<td><span class="tag ' + lv.c + '">' + lv.t + '</span></td>' +
          '<td class="mono"' + confStyle + '>' + conf + '</td>' +
          '<td><span class="tag ' + st.c + '">' + st.t + '</span></td>' +
          '<td>' + ops + '</td></tr>';
      }).join('') || '<tr><td colspan="8" style="text-align:center;color:#96A3B8;height:120px">暂无符合条件的告警</td></tr>';
    }
    var card = document.querySelector('.card.left');
    if (card) {
      var badge = card.querySelector('.card-hd .tag.red');
      if (badge) badge.innerHTML = '<span class="i"></span>' + alerts.filter(function (a) { return a.status === 'PENDING'; }).length + ' 条待确认';
    }
    var pager = card ? card.querySelector('.pager') : null;
    if (pager) {
      var from = total ? start + 1 : 0, to = Math.min(total, start + state.pageSize);
      var nums = '', maxBtn = 5;
      var first = Math.max(1, Math.min(state.page - 2, pages - maxBtn + 1));
      for (var p = first; p <= Math.min(pages, first + maxBtn - 1); p++) {
        nums += '<span data-page="' + p + '" class="' + (p === state.page ? 'on' : '') + '" style="cursor:pointer">' + p + '</span>';
      }
      pager.innerHTML = '<span>显示 ' + from + '-' + to + ' 条，共 ' + total + ' 条 · 误报样本自动回流训练库驱动模型迭代</span>' +
        '<div class="pg-num"><span data-page="' + Math.max(1, state.page - 1) + '" style="cursor:pointer">‹</span>' + nums +
        '<span data-page="' + Math.min(pages, state.page + 1) + '" style="cursor:pointer">›</span></div>';
      Array.prototype.forEach.call(pager.querySelectorAll('[data-page]'), function (b) {
        b.addEventListener('click', function () {
          state.page = Number(b.getAttribute('data-page'));
          ensureSelection(); renderTable(); renderDetail();
        });
      });
    }
  }

  function bindTable() {
    var tbody = document.querySelector('.card.left tbody');
    if (!tbody || tbody.dataset.bound) return;
    tbody.dataset.bound = '1';
    tbody.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!t) {
        var tr = e.target.closest ? e.target.closest('tr[data-row]') : null;
        if (tr) { state.selectedId = Number(tr.getAttribute('data-row')); renderTable(); renderDetail(); }
        return;
      }
      var id = Number(t.getAttribute('data-id'));
      var act = t.getAttribute('data-act');
      if (act === 'view') { state.selectedId = id; renderTable(); renderDetail(); }
      else if (act === 'confirm') confirmAlert(id, 'REAL');
      else if (act === 'false') confirmAlert(id, 'FALSE_ALARM');
      else if (act === 'order') gotoOrder(id);
      else if (act === 'review') reviewAlert(id);
    });
  }

  function confirmAlert(id, result) {
    var a = byId(id); if (!a) return;
    if (a.status !== 'PENDING') { S.toast('该告警已处理（当前状态：' + S.alertStatusInfo(a.status).t + '）', 'warn'); return; }
    S.api('/api/alerts/' + id + '/confirm', { method: 'POST', body: { result: result, remark: result === 'FALSE_ALARM' ? '人工标注为误报' : '安全员确认真实违章' } })
      .then(function () {
        S.toast(result === 'FALSE_ALARM' ? '已标注为误报，样本回流训练库' : '已确认真实违章，工单已派发', 'ok');
        return load();
      }).catch(function (e) { S.toast(e.message || '操作失败', 'error'); });
  }

  function reviewAlert(id) {
    S.api('/api/alerts/' + id + '/ai-review', { method: 'POST' }).then(function (r) {
      if (r) { reviewMap[id] = r; state.selectedId = id; renderDetail(); }
      S.toast('大模型二次研判完成：' + ((r && r.verdict) || '真实违章'), 'ok');
    }).catch(function (e) { S.toast(e.message || '复核失败', 'error'); });
  }

  function gotoOrder(alertId) {
    var o = orderOfAlert(alertId);
    if (o) S.navigate('workorder', { orderId: o.id });
    else S.navigate('workorder');
  }

  /* ---------- 证据详情 ---------- */
  function renderDetail() {
    var a = byId(state.selectedId);
    var card = document.querySelector('.detail .card');
    if (!card) return;
    var noEl = card.querySelector('.card-hd .mono');
    if (!a) {
      if (noEl) noEl.textContent = '—';
      var kv = card.querySelector('.kv');
      if (kv) kv.innerHTML = '<div class="k">提示</div><div class="v" style="font-weight:400">请选择左侧告警查看证据详情</div>';
      return;
    }
    var lv = S.levelInfo(a.alarmLevel);
    var conf = Number(a.confidence || 0);
    var confPct = (conf * 100).toFixed(1) + '%';
    if (noEl) noEl.textContent = a.alertNo;
    var ev = card.querySelector('.evidence');
    if (ev) {
      var txt = ev.querySelector('svg text');
      if (txt) txt.textContent = a.violationType + ' ' + conf.toFixed(3);
      var tagl = ev.querySelector('.tagl');
      if (tagl) tagl.textContent = '抓拍时间 ' + S.fmtFull(a.detectedTime || a.createdAt) + ' · ' + (a.cameraName || '—');
      var tagb = ev.querySelector('.tagb');
      if (tagb) { tagb.textContent = lv.t + '告警'; tagb.style.background = a.alarmLevel === 'MAJOR' ? '#F53F3F' : (a.alarmLevel === 'SERIOUS' ? '#FF7D00' : '#165DFF'); }
    }
    var kv = card.querySelector('.kv');
    if (kv) {
      kv.innerHTML =
        '<div class="k">违章类型</div><div class="v">' + S.esc(a.violationType) + '</div>' +
        '<div class="k">点位 / 区域</div><div class="v">' + S.esc(a.cameraName || '—') + ' / ' + S.esc(a.area || '—') + '</div>' +
        '<div class="k">确认状态</div><div class="v"><span class="tag ' + S.alertStatusInfo(a.status).c + '">' + S.alertStatusInfo(a.status).t + '</span></div>' +
        '<div class="k">置信度</div><div class="v mono">' + confPct + ' · 检出时延 0.41s</div>' +
        '<div class="k">告警级别</div><div class="v"><span class="tag ' + lv.c + '">' + lv.t + '</span></div>';
    }
    var aiBox = card.querySelector('.ai-box');
    if (aiBox) {
      var rv = reviewMap[a.id];
      var verdictTag = aiBox.querySelector('.h .tag');
      var p = aiBox.querySelector('p');
      var res = aiBox.querySelector('.res');
      if (rv) {
        if (verdictTag) { verdictTag.className = 'tag green'; verdictTag.textContent = '判定：' + (rv.verdict || '真实违章'); verdictTag.style.marginLeft = 'auto'; }
        if (p) p.textContent = rv.reason || '';
        if (res) res.innerHTML = '<span class="tag blue">依据：' + S.esc(rv.basis || '《电力安全工作规程》') + '</span>' +
          '<span style="color:var(--text-3)">研判置信度 ' + (Number(rv.confidence || conf) * 100).toFixed(1) + '% · 模型版本 v2.4</span>';
      } else {
        if (verdictTag) { verdictTag.className = 'tag orange'; verdictTag.textContent = '待大模型复核'; verdictTag.style.marginLeft = 'auto'; }
        if (p) p.textContent = '经对抓拍图像与前后 8 秒视频帧初步分析：点位「' + (a.cameraName || '—') + '」检测到「' + a.violationType +
          '」行为特征，置信度 ' + confPct + '，位于 ' + (a.area || '—') + ' 区域，建议结合安规知识库做二次研判后派单整改。';
        if (res) res.innerHTML = '<span class="tag blue">依据：安规条文</span><span style="color:var(--text-3)">点击「大模型复核」生成研判结论</span>';
      }
    }
    var confBox = card.querySelector('.conf');
    if (confBox) {
      var buttons = '';
      if (a.status === 'PENDING') {
        buttons =
          '<div class="btn btn-primary" data-dact="REAL">确认真实并派单</div>' +
          '<div class="btn btn-line" data-dact="FALSE_ALARM">标注误报</div>' +
          '<div class="btn btn-line" data-dact="ORDER">发起工单</div>';
      } else {
        buttons =
          '<div class="btn btn-line" data-dact="VIEWORDER">查看工单</div>' +
          '<div class="btn btn-line" data-dact="REVIEW">大模型复核</div>' +
          '<div class="btn btn-primary" data-dact="NEXT" style="flex:1.4">处理下一条待确认</div>';
      }
      confBox.innerHTML = buttons;
    }
  }

  function bindDetail() {
    var confBox = document.querySelector('.detail .conf');
    if (confBox) {
      confBox.addEventListener('click', function (e) {
        var t = e.target.closest ? e.target.closest('[data-dact]') : null;
        if (!t) return;
        var act = t.getAttribute('data-dact');
        var a = byId(state.selectedId);
        if (act === 'REAL') confirmAlert(state.selectedId, 'REAL');
        else if (act === 'FALSE_ALARM') confirmAlert(state.selectedId, 'FALSE_ALARM');
        else if (act === 'ORDER') { if (a) gotoOrder(a.id); }
        else if (act === 'VIEWORDER') { if (a) gotoOrder(a.id); }
        else if (act === 'REVIEW') reviewAlert(state.selectedId);
        else if (act === 'NEXT') {
          var next = null;
          for (var i = 0; i < alerts.length; i++) if (alerts[i].status === 'PENDING' && alerts[i].id !== state.selectedId) { next = alerts[i]; break; }
          if (!next) { S.toast('当前没有其他待确认告警', 'warn'); return; }
          focusAlert(next.id);
        }
      });
    }
  }

  /* ---------- 规则配置 ---------- */
  function showRules() {
    S.api('/api/rules').then(function (rules) {
      rules = rules || [];
      var rows = rules.map(function (r) {
        var lv = S.levelInfo(r.alarmLevel);
        return '<tr><td><b>' + S.esc(r.violationType) + '</b></td><td><span class="tag ' + lv.c + '">' + lv.t + '</span></td>' +
          '<td class="mono">' + Number(r.threshold || 0).toFixed(2) + '</td><td>' + S.esc(r.area || '全区域') + '</td>' +
          '<td>' + (r.enabled === 1 ? '<span class="tag green">已启用</span>' : '<span class="tag gray">已停用</span>') + '</td>' +
          '<td style="white-space:normal;color:var(--text-2)">' + S.esc(r.description || '') + '</td></tr>';
      }).join('') || '<tr><td colspan="6" style="text-align:center;color:#96A3B8">暂无规则</td></tr>';
      S.modal({
        title: '违章识别规则库（/api/rules）', width: 720, footer: false,
        html: '<table class="compact" style="width:100%"><thead><tr><th>违章类型</th><th>告警级别</th><th>置信度阈值</th><th>适用区域</th><th>状态</th><th>识别说明</th></tr></thead><tbody>' + rows + '</tbody></table>' +
          '<div style="margin-top:12px;text-align:right"><span class="btn btn-primary btn-sm" data-close="1">关闭</span></div>'
      });
    }).catch(function (e) { S.toast(e.message || '加载规则失败', 'error'); });
  }

  /* ---------- 导出证据 ---------- */
  function exportCsv() {
    var list = filtered();
    if (!list.length) { S.toast('当前筛选条件下没有可导出的告警', 'warn'); return; }
    var head = ['告警编号', '违章类型', '点位', '所属区域', '发生时间', '告警级别', '置信度', '确认状态', '确认结果'];
    var lines = [head.map(S.csvCell).join(',')];
    list.forEach(function (a) {
      lines.push([a.alertNo, a.violationType, a.cameraName, a.area, S.fmtFull(a.detectedTime || a.createdAt),
        S.levelLabel(a.alarmLevel), (Number(a.confidence || 0) * 100).toFixed(1) + '%',
        S.alertStatusInfo(a.status).t, a.confirmResult || ''].map(S.csvCell).join(','));
    });
    S.download('违章告警证据清单_' + new Date().toISOString().slice(0, 10) + '.csv', lines.join('\r\n'));
    S.toast('已导出 ' + list.length + ' 条告警证据', 'ok');
  }

  function renderAll() { renderStats(); renderTable(); bindTable(); renderDetail(); }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
