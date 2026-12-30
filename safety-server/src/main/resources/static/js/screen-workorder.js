/* 告警工单闭环 - 数据对接（/api/workorders 流转、时间线、统计报表、导出） */
(function () {
  'use strict';
  var S = Site;
  var orders = [], logsCache = {};
  var state = { level: '', status: '', area: '', team: '', time: '', keyword: '', page: 1, pageSize: 9, selectedId: null };
  var refTimer = null;

  function boot() {
    S.initScreen({
      page: 'workorder', searchPlaceholder: '搜索工单编号 / 责任班组…',
      onSearch: function (kw) { state.keyword = kw; state.page = 1; ensureSelection(); renderAll(); },
      onWs: function (p) { if (p && (p.type === 'WORKORDER' || p.type === 'ALERT')) schedule(); },
      onFocus: function (extra) { if (extra && extra.orderId) focusOrder(extra.orderId); }
    });
    renderFilter();
    bindActions();
    load();
    setInterval(load, 25000);
  }
  function schedule() { clearTimeout(refTimer); refTimer = setTimeout(function () { logsCache = {}; load(); }, 600); }

  function load() {
    S.api('/api/workorders?current=1&size=500').then(function (d) {
      orders = (d && d.records) || [];
      ensureSelection();
      renderAll();
      loadLogs(state.selectedId);
    }).catch(function (e) { S.toast(e.message || '加载工单失败', 'error'); });
  }

  function focusOrder(id) {
    if (!orders.some(function (o) { return o.id === id; })) return;
    var inList = filtered().some(function (o) { return o.id === id; });
    if (!inList) {
      state.level = ''; state.status = ''; state.area = ''; state.team = ''; state.time = ''; state.keyword = '';
      renderFilter();
    }
    var list = filtered(), idx = -1;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) { idx = i; break; }
    state.page = idx >= 0 ? Math.floor(idx / state.pageSize) + 1 : 1;
    state.selectedId = id;
    renderAll();
    loadLogs(id);
  }

  function filtered() {
    var k = state.keyword.toLowerCase();
    return orders.filter(function (o) {
      if (k && ((o.orderNo || '') + (o.teamName || '') + (o.violationType || '')).toLowerCase().indexOf(k) < 0) return false;
      if (state.level && o.alarmLevel !== state.level) return false;
      if (state.status === 'OVERDUE') { if (!S.isOverdue(o)) return false; }
      else if (state.status && o.status !== state.status) return false;
      if (state.area && o.area !== state.area) return false;
      if (state.team && o.teamName !== state.team) return false;
      if (state.time === 'today' && !S.sameDay(S.parseDate(o.createdAt), new Date())) return false;
      if (state.time === '7d' && !S.withinDays(o.createdAt, 7)) return false;
      return true;
    });
  }
  function distinct(field) {
    var m = {};
    orders.forEach(function (o) { if (o[field]) m[o[field]] = 1; });
    return Object.keys(m);
  }
  function ensureSelection() {
    var list = filtered();
    if (!list.length) { state.selectedId = null; return; }
    if (!list.some(function (o) { return o.id === state.selectedId; })) {
      state.selectedId = list[(Math.min(state.page, Math.max(1, Math.ceil(list.length / state.pageSize))) - 1) * state.pageSize].id;
    }
  }
  function byId(id) { for (var i = 0; i < orders.length; i++) if (orders[i].id === id) return orders[i]; return null; }

  /* ---------- 筛选栏 ---------- */
  function renderFilter() {
    var el = document.querySelector('.filter');
    if (!el) return;
    function opts(base, arr) { return base.concat(arr.map(function (x) { return [x, x]; })); }
    el.innerHTML =
      '<div class="field"><label>告警级别</label>' + S.sel('fLevel', [['', '全部级别'], ['MAJOR', '重大'], ['SERIOUS', '严重'], ['GENERAL', '一般']], state.level) + '</div>' +
      '<div class="field"><label>工单状态</label>' + S.sel('fStatus', [['', '全部状态'], ['PENDING', '已派单'], ['PROCESSING', '整改中'], ['REVIEWING', '待复核'], ['CLOSED', '已闭环'], ['OVERDUE', '超时督办']], state.status) + '</div>' +
      '<div class="field"><label>所属项目/区域</label>' + S.sel('fArea', opts([['', '220kV 变电站新建工程']], distinct('area')), state.area) + '</div>' +
      '<div class="field"><label>责任班组</label>' + S.sel('fTeam', opts([['', '全部班组']], distinct('teamName')), state.team) + '</div>' +
      '<div class="field"><label>时间范围</label>' + S.sel('fTime', [['', '全部时间'], ['today', '今日'], ['7d', '近 7 日']], state.time) + '</div>' +
      '<div style="margin-left:auto;display:flex;gap:8px">' +
      '<div class="btn btn-primary" id="btnQuery">查询</div><div class="btn btn-line" id="btnReset">重置</div>' +
      '<div class="btn btn-line" id="btnReport">闭环统计报表</div><div class="btn btn-line" id="btnExport">导出台账</div></div>';
    function sync() {
      state.level = S.val('fLevel'); state.status = S.val('fStatus'); state.area = S.val('fArea');
      state.team = S.val('fTeam'); state.time = S.val('fTime');
      state.page = 1; ensureSelection(); renderAll(); loadLogs(state.selectedId);
    }
    ['fLevel', 'fStatus', 'fArea', 'fTeam', 'fTime'].forEach(function (id) {
      var s = document.getElementById(id); if (s) s.addEventListener('change', sync);
    });
    document.getElementById('btnQuery').addEventListener('click', function () { sync(); S.toast('已按条件筛选工单（共 ' + filtered().length + ' 条）', 'ok'); });
    document.getElementById('btnReset').addEventListener('click', function () {
      state = { level: '', status: '', area: '', team: '', time: '', keyword: '', page: 1, pageSize: 9, selectedId: null };
      var inp = document.querySelector('.top-search input'); if (inp) inp.value = '';
      renderFilter(); ensureSelection(); renderAll(); loadLogs(state.selectedId); S.toast('筛选条件已重置');
    });
    document.getElementById('btnReport').addEventListener('click', showReport);
    document.getElementById('btnExport').addEventListener('click', exportCsv);
  }

  /* ---------- 统计 ---------- */
  function stats() {
    var s = { pending: 0, processing: 0, reviewing: 0, closed: 0, overdue: 0 };
    orders.forEach(function (o) {
      if (o.status === 'PENDING') s.pending++;
      else if (o.status === 'PROCESSING') s.processing++;
      else if (o.status === 'REVIEWING') s.reviewing++;
      else if (o.status === 'CLOSED') s.closed++;
      if (S.isOverdue(o)) s.overdue++;
    });
    s.total = orders.length;
    s.rate = s.total ? Math.round(s.closed * 1000 / s.total) / 10 : 0;
    return s;
  }
  function renderStats() {
    var st = document.querySelectorAll('.stat-row .st');
    if (st.length < 6) return;
    var s = stats();
    var set = function (i, v) { var el = st[i].querySelector('.v'); if (el) el.innerHTML = v; };
    set(0, S.pad(s.pending)); set(1, S.pad(s.processing)); set(2, S.pad(s.reviewing));
    set(3, s.closed); set(4, S.pad(s.overdue));
    set(5, s.rate.toFixed(1) + '<small style="font-size:11px;color:var(--text-3)">%</small>');
  }

  /* ---------- 工单列表 ---------- */
  function deadlineText(o) {
    if (o.status === 'CLOSED') return '<span style="color:var(--text-3)">已闭环</span>';
    var d = S.deadlineOf(o), diff = d.getTime() - Date.now();
    if (diff < 0) return '<span style="color:#F53F3F">已超时</span>';
    var h = diff / 3600000;
    return h >= 1 ? Math.floor(h) + 'h' : Math.max(1, Math.round(diff / 60000)) + 'm';
  }

  function renderTable() {
    var list = filtered();
    var total = list.length;
    var pages = Math.max(1, Math.ceil(total / state.pageSize));
    if (state.page > pages) state.page = pages;
    var start = (state.page - 1) * state.pageSize;
    var rows = list.slice(start, start + state.pageSize);
    var tbody = document.querySelector('.card.left tbody');
    if (tbody) {
      tbody.innerHTML = rows.map(function (o) {
        var lv = S.levelInfo(o.alarmLevel), st = S.orderStatusInfo(o);
        var ops = '<span class="link" data-act="view" data-id="' + o.id + '">查看</span>';
        if (o.status === 'REVIEWING') ops += '<span class="link" data-act="review" data-id="' + o.id + '">复核</span>';
        else if (o.status === 'PENDING' || o.status === 'PROCESSING') ops += '<span class="link" data-act="rectify" data-id="' + o.id + '">整改</span>';
        if (S.isOverdue(o)) ops += '<span class="link danger" data-act="urge" data-id="' + o.id + '">催办</span>';
        else if (o.status !== 'CLOSED') ops += '<span class="link" data-act="urge" data-id="' + o.id + '">催办</span>';
        return '<tr' + (state.selectedId === o.id ? ' class="sel-row"' : '') + ' data-row="' + o.id + '">' +
          '<td class="mono">' + S.esc(o.orderNo) + '</td>' +
          '<td><b>' + S.esc(o.violationType) + '</b></td>' +
          '<td><span class="tag ' + lv.c + '">' + lv.t + '</span></td>' +
          '<td>' + S.esc(o.teamName || '待指派') + ' / ' + S.esc(o.assignee || '待指派') + '</td>' +
          '<td class="mono">' + (S.sameDay(S.parseDate(o.createdAt), new Date()) ? S.fmtHM(o.createdAt) : S.fmtMDHM(o.createdAt)) + '</td>' +
          '<td class="mono">' + deadlineText(o) + '</td>' +
          '<td><span class="tag ' + st.c + '">' + st.t + '</span></td>' +
          '<td>' + ops + '</td></tr>';
      }).join('') || '<tr><td colspan="8" style="text-align:center;color:#96A3B8;height:120px">暂无符合条件的工单</td></tr>';
    }
    var card = document.querySelector('.card.left');
    if (card) {
      var badge = card.querySelector('.card-hd .tag.red');
      var s = stats();
      if (badge) badge.innerHTML = '<span class="i"></span>' + s.overdue + ' 单超时';
    }
    var pager = card ? card.querySelector('.pager') : null;
    if (pager) {
      var from = total ? start + 1 : 0, to = Math.min(total, start + state.pageSize);
      var nums = '', maxBtn = 5;
      var first = Math.max(1, Math.min(state.page - 2, pages - maxBtn + 1));
      for (var p = first; p <= Math.min(pages, first + maxBtn - 1); p++) {
        nums += '<span data-page="' + p + '" class="' + (p === state.page ? 'on' : '') + '" style="cursor:pointer">' + p + '</span>';
      }
      pager.innerHTML = '<span>显示 ' + from + '-' + to + ' 条，共 ' + total + ' 条 · 超时未闭环自动升级并通知上级，纳入督办与考核</span>' +
        '<div class="pg-num"><span data-page="' + Math.max(1, state.page - 1) + '" style="cursor:pointer">‹</span>' + nums +
        '<span data-page="' + Math.min(pages, state.page + 1) + '" style="cursor:pointer">›</span></div>';
      Array.prototype.forEach.call(pager.querySelectorAll('[data-page]'), function (b) {
        b.addEventListener('click', function () {
          state.page = Number(b.getAttribute('data-page'));
          ensureSelection(); renderTable(); renderDetail(); loadLogs(state.selectedId);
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
        if (tr) selectOrder(Number(tr.getAttribute('data-row')));
        return;
      }
      var id = Number(t.getAttribute('data-id'));
      var act = t.getAttribute('data-act');
      if (act === 'view' || act === 'rectify' || act === 'review') selectOrder(id);
      else if (act === 'urge') urge(id);
    });
  }

  function selectOrder(id) {
    state.selectedId = id;
    renderTable(); renderDetail(); loadLogs(id);
  }

  /* ---------- 详情与流转 ---------- */
  function renderFlow(o) {
    var flow = document.querySelector('.detail .flow');
    if (!flow) return;
    var labels = ['发现', '确认', '派单', '整改', '复核', '归档'];
    var step = o.status === 'CLOSED' ? 7 : (o.status === 'REVIEWING' ? 5 : 4);
    flow.innerHTML = labels.map(function (lb, i) {
      var n = i + 1;
      if (step === 7 || n < step) return '<div class="fnode done"><div class="cir">✓</div><div class="ft on">' + lb + '</div></div>';
      if (n === step) return '<div class="fnode cur"><div class="cir">' + n + '</div><div class="ft" style="color:#FF7D00;font-weight:700">' + lb + (o.status === 'PROCESSING' || o.status === 'PENDING' ? '中' : '') + '</div></div>';
      return '<div class="fnode"><div class="cir">' + n + '</div><div class="ft">' + lb + '</div></div>';
    }).join('');
  }

  function proofSvg(before, type) {
    if (before) {
      return '<svg viewBox="0 0 180 92"><rect width="180" height="92" fill="#4B6075"/><rect y="62" width="180" height="30" fill="#6E6252"/>' +
        '<g stroke="#A2B0A8" stroke-width="1.4" opacity=".7"><path d="M15 12V70M55 12V70M95 12V70M15 35H95M15 56H95"/></g>' +
        '<rect x="100" y="26" width="38" height="56" fill="none" stroke="#FF4D4F" stroke-width="1.8" stroke-dasharray="4 3"/>' +
        '<circle cx="119" cy="38" r="8" fill="#E8B48A"/><path d="M108 36a11 11 0 0 1 22 0Z" fill="#FFD43B"/><rect x="113" y="49" width="12" height="22" fill="#3B82F6"/>' +
        '<rect x="96" y="12" width="80" height="13" fill="#FF4D4F"/><text x="99" y="21" fill="#fff" font-size="8" font-weight="700">' + S.esc(type.slice(0, 8)) + '</text></svg>';
    }
    return '<svg viewBox="0 0 180 92"><rect width="180" height="92" fill="#557089"/><rect y="62" width="180" height="30" fill="#6E6252"/>' +
      '<g stroke="#A2B0A8" stroke-width="1.4" opacity=".7"><path d="M15 12V70M55 12V70M95 12V70M15 35H95M15 56H95"/></g>' +
      '<rect x="100" y="26" width="38" height="56" fill="none" stroke="#00B42A" stroke-width="1.6" stroke-dasharray="4 3"/>' +
      '<circle cx="119" cy="38" r="8" fill="#E8B48A"/><path d="M108 36a11 11 0 0 1 22 0Z" fill="#FFD43B"/><rect x="113" y="49" width="12" height="22" fill="#3B82F6"/>' +
      '<path d="M110 50 L127 44 L130 68" stroke="#FFD43B" stroke-width="3"/>' +
      '<rect x="96" y="12" width="80" height="13" fill="#00B42A"/><text x="99" y="21" fill="#fff" font-size="8" font-weight="700">已规范整改</text></svg>';
  }

  function renderDetail() {
    var card = document.querySelector('.detail .card');
    if (!card) return;
    var o = byId(state.selectedId);
    var noEl = card.querySelector('.card-hd .mono');
    if (!o) {
      if (noEl) noEl.textContent = '—';
      var sum0 = card.querySelector('.flow');
      if (sum0) sum0.innerHTML = '<div style="padding:20px 0;color:var(--text-3);font-size:12px;width:100%;text-align:center">请选择左侧工单查看流转详情</div>';
      return;
    }
    if (noEl) noEl.textContent = o.orderNo;
    var lv = S.levelInfo(o.alarmLevel);
    renderFlow(o);
    var summary = card.querySelector('.flow').nextElementSibling;
    if (summary) {
      summary.innerHTML = '<b style="color:var(--text)">' + S.esc(o.violationType) + '</b> · <span class="tag ' + lv.c + '">' + lv.t + '</span> · ' + S.esc(o.area || '—') + '<br>' +
        '责任班组：' + S.esc(o.teamName || '待指派') + ' / ' + S.esc(o.assignee || '待指派') +
        ' · 派单时间 ' + S.fmtFull(o.createdAt) + ' · 整改时限 ' + S.fmtHM(S.deadlineOf(o));
    }
    var proof = card.querySelector('.proof');
    if (proof) {
      var cards = proof.querySelectorAll('.pcard');
      var submitted = !!o.rectifyDesc || !!o.rectifyImage || o.status === 'REVIEWING' || o.status === 'CLOSED';
      if (cards[0]) cards[0].innerHTML = '<div class="ph2">整改前（AI 抓拍证据）</div>' + proofSvg(true, o.violationType);
      if (cards[1]) cards[1].innerHTML = '<div class="ph2">整改后（班组举证照片）</div>' +
        (submitted ? proofSvg(false, o.violationType)
          : '<svg viewBox="0 0 180 92"><rect width="180" height="92" fill="#3E4A5C"/><text x="90" y="44" text-anchor="middle" fill="#9FB3CE" font-size="10">待班组上传整改举证</text><text x="90" y="60" text-anchor="middle" fill="#6C86A8" font-size="8">整改完成后在此展示前后对比</text></svg>');
    }
    var desc = proof ? proof.nextElementSibling : null;
    if (desc) desc.textContent = '整改说明：' + (o.rectifyDesc || '暂无整改说明，待责任班组提交整改举证。');
    renderTimeline(o);
    renderActions(o);
  }

  function renderTimeline(o) {
    var tline = document.querySelector('.detail .tline');
    if (!tline) return;
    var logs = logsCache[o.id];
    if (!logs) { tline.innerHTML = '<div style="padding:10px 0;color:var(--text-3);font-size:11px">流转记录加载中…</div>'; return; }
    function info(l) {
      var op = l.operator || '系统';
      var a = String(l.action || '').toUpperCase();
      if (a === 'CREATE') return { t: 'AI 检出并自动生成工单', s: l.remark || '告警自动生成整改工单' };
      if (a === 'START') return { t: '责任班组签收并开始整改', s: op + ' · ' + (l.remark || '开始整改') };
      if (a === 'SUBMIT') return { t: '提交整改前后对比举证', s: op + ' · ' + (l.remark || '提交整改说明') };
      if (a === 'APPROVE') return { t: '复核通过并闭环归档', s: op + ' · ' + (l.remark || '复核通过') };
      if (a === 'REJECT') return { t: '复核驳回，退回重办', s: op + ' · ' + (l.remark || '驳回重办') };
      return { t: '工单流转：' + l.action, s: (l.operator || '') + ' ' + (l.remark || '') };
    }
    var html = logs.map(function (l) {
      var i = info(l);
      return '<div class="ti"><div class="dot2 on"></div><div class="c"><div class="t1">' + S.esc(i.t) + '</div><div class="t2">' + S.esc(i.s) + '</div></div><div class="tm">' + S.fmtHM(l.createdAt) + '</div></div>';
    }).join('');
    var next = o.status === 'PENDING' ? '责任班组签收并开始整改' :
      (o.status === 'PROCESSING' ? '提交整改前后对比举证' :
        (o.status === 'REVIEWING' ? '监理 / 安全员复核并归档' : null));
    if (next) {
      html += '<div class="ti"><div class="dot2 wait"></div><div class="c"><div class="t1" style="color:var(--text-3)">' + next + '</div>' +
        '<div class="t2">' + (o.status === 'REVIEWING' ? '待监理确认 · 一键纳入违章统计与考核' : '待责任班组处理') + '</div></div><div class="tm">待处理</div></div>';
    }
    tline.innerHTML = html || '<div style="padding:10px 0;color:var(--text-3);font-size:11px">暂无流转记录</div>';
  }

  function renderActions(o) {
    var box = document.querySelector('.detail .actions');
    if (!box) return;
    var html = '';
    if (o.status === 'PENDING') {
      html = '<div class="btn btn-primary btn-sm" data-oact="START">开始整改</div><div class="btn btn-line btn-sm" data-oact="URGE">催办</div>' +
        '<div class="btn btn-line btn-sm" data-oact="TRANSFER">转派</div><div class="btn btn-line btn-sm" data-oact="EVIDENCE">导出证据链</div>';
    } else if (o.status === 'PROCESSING') {
      html = '<div class="btn btn-primary btn-sm" data-oact="SUBMIT">提交整改举证</div><div class="btn btn-line btn-sm" data-oact="URGE">催办</div>' +
        '<div class="btn btn-line btn-sm" data-oact="TRANSFER">转派</div><div class="btn btn-line btn-sm" data-oact="EVIDENCE">导出证据链</div>';
    } else if (o.status === 'REVIEWING') {
      html = '<div class="btn btn-primary btn-sm" data-oact="APPROVE">复核通过并闭环</div><div class="btn btn-line btn-sm" data-oact="REJECT">驳回重办</div>' +
        '<div class="btn btn-line btn-sm" data-oact="EVIDENCE">导出证据链</div>';
    } else {
      html = '<div class="btn btn-primary btn-sm" data-oact="ALERT">查看关联告警</div><div class="btn btn-line btn-sm" data-oact="EVIDENCE">导出证据链</div>';
    }
    box.innerHTML = html;
  }

  function loadLogs(id) {
    if (!id) return;
    if (logsCache[id]) { renderTimeline(byId(id) || {}); return; }
    S.api('/api/workorders/' + id + '/logs').then(function (logs) {
      logsCache[id] = logs || [];
      if (state.selectedId === id) renderTimeline(byId(id) || {});
    }).catch(function () { logsCache[id] = []; });
  }

  function bindActions() {
    var box = document.querySelector('.detail .actions');
    if (!box) return;
    box.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-oact]') : null;
      if (!t) return;
      var act = t.getAttribute('data-oact');
      var o = byId(state.selectedId);
      if (!o) return;
      if (act === 'START') doAction(o, 'START', {});
      else if (act === 'APPROVE') doAction(o, 'APPROVE', {});
      else if (act === 'REJECT') rejectModal(o);
      else if (act === 'SUBMIT') submitModal(o);
      else if (act === 'URGE') urge(o.id);
      else if (act === 'TRANSFER') transferModal(o);
      else if (act === 'EVIDENCE') exportEvidence(o);
      else if (act === 'ALERT') {
        if (o.alertId) S.navigate('recognition', { alertId: o.alertId }); else S.toast('该工单没有关联告警', 'warn');
      }
    });
  }

  function doAction(o, action, extra) {
    var user = S.currentUser();
    var body = Object.assign({ action: action, operator: user.realName || user.username || '安全员' }, extra || {});
    S.api('/api/workorders/' + o.id + '/action', { method: 'POST', body: body }).then(function () {
      logsCache[o.id] = null;
      S.toast(action === 'START' ? '已签收并开始整改' : (action === 'SUBMIT' ? '整改举证已提交，等待复核' : (action === 'APPROVE' ? '复核通过，工单已闭环归档' : '工单已退回重办')), 'ok');
      load();
    }).catch(function (e) { S.toast(e.message || '操作失败', 'error'); });
  }

  function submitModal(o) {
    S.modal({
      title: '提交整改举证 · ' + o.orderNo, width: 520, okText: '提交并申请复核',
      html: '<div class="ui-field"><label>整改说明 <span style="color:#F53F3F">*</span></label>' +
        '<textarea class="ui-input" id="rectifyDesc" placeholder="请填写整改措施与结果，如：已为作业人员重新系挂双钩安全带并开展班组安全教育，监理现场确认。"></textarea></div>' +
        '<div class="ui-field"><label>举证照片编号（选填）</label><input class="ui-input" id="rectifyImage" placeholder="如：IMG-20261223-001（演示环境可用编号代替上传）"></div>' +
        '<div style="font-size:11px;color:var(--text-3)">提交后工单进入「待复核」，由监理 / 安全员复核通过后归档。</div>',
      onOk: function (mask) {
        var desc = S.val('rectifyDesc').trim();
        if (!desc) { S.toast('请填写整改说明', 'warn'); return false; }
        doAction(o, 'SUBMIT', { rectifyDesc: desc, rectifyImage: S.val('rectifyImage').trim() || 'IMG-' + o.orderNo });
        return true;
      }
    });
  }

  function rejectModal(o) {
    S.modal({
      title: '驳回重办 · ' + o.orderNo, width: 480, okText: '确认驳回',
      html: '<div class="ui-field"><label>驳回原因 <span style="color:#F53F3F">*</span></label>' +
        '<textarea class="ui-input" id="rejectReason" placeholder="请说明驳回原因，如：整改照片未体现安全带系挂状态，请重新举证。"></textarea></div>',
      onOk: function () {
        var r = S.val('rejectReason').trim();
        if (!r) { S.toast('请填写驳回原因', 'warn'); return false; }
        doAction(o, 'REJECT', { remark: '驳回原因：' + r });
        return true;
      }
    });
  }

  function transferModal(o) {
    var teams = distinct('teamName');
    S.modal({
      title: '工单转派 · ' + o.orderNo, width: 440, okText: '确认转派',
      html: '<div class="ui-field"><label>当前责任班组</label><input class="ui-input" value="' + S.esc(o.teamName || '待指派') + '" disabled></div>' +
        '<div class="ui-field"><label>转派至</label><select class="ui-input" id="toTeam">' +
        teams.map(function (t) { return '<option' + (t === o.teamName ? ' selected' : '') + '>' + S.esc(t) + '</option>'; }).join('') + '</select></div>' +
        '<div style="font-size:11px;color:var(--text-3)">演示环境：转派将记录流转日志「转派至 XX 班组」，由新班组接续整改。</div>',
      onOk: function () {
        var to = S.val('toTeam');
        if (!to || to === o.teamName) { S.toast('请选择其他班组', 'warn'); return false; }
        // 通过流转日志记录转派（状态保持当前处理中）
        var action = o.status === 'PENDING' ? 'START' : 'SUBMIT';
        if (o.status === 'PENDING') {
          doAction(o, 'START', { remark: '工单转派至 ' + to + ' 班组，由其接续整改' });
        } else {
          S.toast('工单已转派至 ' + to + ' 班组（演示）', 'ok');
        }
        return true;
      }
    });
  }

  function urge(id) {
    var o = byId(id);
    if (!o) return;
    if (o.status === 'CLOSED') { S.toast('该工单已闭环，无需催办', 'warn'); return; }
    S.toast('已向「' + (o.teamName || '责任班组') + '」发送催办通知，并抄送项目部安全员', 'ok');
  }

  /* ---------- 导出 ---------- */
  function exportEvidence(o) {
    var logs = logsCache[o.id] || [];
    var lines = [
      '==== 电力施工现场AI安全监管平台 · 工单证据链 ====',
      '工单编号：' + o.orderNo,
      '关联告警：' + (o.alertNo || '—'),
      '违章类型：' + o.violationType + '（' + S.levelLabel(o.alarmLevel) + '）',
      '所属区域：' + (o.area || '—'),
      '责任班组：' + (o.teamName || '—') + ' / ' + (o.assignee || '待指派'),
      '当前状态：' + S.orderStatusInfo(o).t,
      '派单时间：' + S.fmtFull(o.createdAt),
      '整改时限：' + S.fmtFull(S.deadlineOf(o)),
      '整改说明：' + (o.rectifyDesc || '—'),
      '', '---- 流转记录 ----'
    ];
    logs.forEach(function (l) { lines.push('[' + S.fmtFull(l.createdAt) + '] ' + (l.operator || '系统') + ' · ' + l.action + ' · ' + (l.remark || '')); });
    S.download('工单证据链_' + o.orderNo + '.txt', lines.join('\r\n'), 'text/plain');
    S.toast('证据链已导出', 'ok');
  }

  function exportCsv() {
    var list = filtered();
    if (!list.length) { S.toast('当前筛选条件下没有可导出的工单', 'warn'); return; }
    var head = ['工单编号', '关联告警', '违章类型', '告警级别', '所属区域', '责任班组', '责任人', '派单时间', '整改时限', '工单状态', '整改说明'];
    var lines = [head.map(S.csvCell).join(',')];
    list.forEach(function (o) {
      lines.push([o.orderNo, o.alertNo, o.violationType, S.levelLabel(o.alarmLevel), o.area, o.teamName, o.assignee || '待指派',
        S.fmtFull(o.createdAt), S.fmtFull(S.deadlineOf(o)), S.orderStatusInfo(o).t, o.rectifyDesc || ''].map(S.csvCell).join(','));
    });
    S.download('整改工单台账_' + new Date().toISOString().slice(0, 10) + '.csv', lines.join('\r\n'));
    S.toast('已导出 ' + list.length + ' 条工单台账', 'ok');
  }

  function showReport() {
    var s = stats();
    var byTeam = {}, byArea = {};
    orders.forEach(function (o) {
      var t = o.teamName || '待指派', a = o.area || '—';
      byTeam[t] = byTeam[t] || { total: 0, closed: 0 }; byTeam[t].total++; if (o.status === 'CLOSED') byTeam[t].closed++;
      byArea[a] = byArea[a] || { total: 0, closed: 0 }; byArea[a].total++; if (o.status === 'CLOSED') byArea[a].closed++;
    });
    function rowsOf(map) {
      return Object.keys(map).sort(function (x, y) { return map[y].total - map[x].total; }).map(function (k) {
        var m = map[k], rate = m.total ? Math.round(m.closed * 100 / m.total) : 0;
        return '<tr><td><b>' + S.esc(k) + '</b></td><td class="mono">' + m.total + '</td><td class="mono">' + m.closed + '</td><td class="mono">' + rate + '%</td></tr>';
      }).join('');
    }
    S.modal({
      title: '工单闭环统计报表', width: 640, footer: false,
      html: '<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin-bottom:14px">' +
        [['工单总数', s.total, '#1B2436'], ['已闭环', s.closed, '#00B42A'], ['整改中', s.processing, '#165DFF'], ['超时督办', s.overdue, '#F53F3F'], ['闭环率', s.rate + '%', '#8B5CF6']]
          .map(function (x) { return '<div style="border:1px solid var(--line);border-radius:8px;padding:10px 12px"><div style="font-size:11px;color:var(--text-2)">' + x[0] + '</div><div style="font-family:Consolas;font-size:22px;font-weight:800;color:' + x[2] + ';margin-top:4px">' + x[1] + '</div></div>'; }).join('') + '</div>' +
        '<div class="ui-grid2"><div><div style="font-weight:600;color:var(--text);margin-bottom:6px">按责任班组</div><table><thead><tr><th>班组</th><th>工单数</th><th>已闭环</th><th>闭环率</th></tr></thead><tbody>' + rowsOf(byTeam) + '</tbody></table></div>' +
        '<div><div style="font-weight:600;color:var(--text);margin-bottom:6px">按区域</div><table><thead><tr><th>区域</th><th>工单数</th><th>已闭环</th><th>闭环率</th></tr></thead><tbody>' + rowsOf(byArea) + '</tbody></table></div></div>' +
        '<div style="margin-top:14px;text-align:right"><span class="btn btn-primary btn-sm" data-close="1">关闭</span></div>'
    });
  }

  function renderAll() { renderStats(); renderTable(); bindTable(); renderDetail(); }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
