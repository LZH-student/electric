/* 现场视频流接入 - 数据对接（/api/cameras 台账、筛选、新增/编辑、导出） */
(function () {
  'use strict';
  var S = Site;
  var all = [], pendingByCam = {};
  var state = { keyword: '', area: '', pointType: '', protocol: '', online: '', ai: '', page: 1, pageSize: 5, selectedId: null };
  var refTimer = null;

  var SCENES = [
    '<svg viewBox="0 0 300 165" preserveAspectRatio="xMidYMid slice"><rect width="300" height="165" fill="#4A5F74"/><path d="M0 110 L300 110V165H0Z" fill="#6E6353"/><g stroke="#9AA8A0" stroke-width="1.5" opacity=".7"><path d="M20 30V130M70 30V130M120 30V130M20 60H120M20 95H120"/></g><rect x="150" y="90" width="34" height="52" fill="none" stroke="#FF4D4F" stroke-width="1.8" stroke-dasharray="4 3"/><circle cx="167" cy="101" r="7" fill="#E8B48A"/><rect x="161" y="110" width="12" height="22" fill="#FF7D00"/></svg>',
    '<svg viewBox="0 0 300 165" preserveAspectRatio="xMidYMid slice"><rect width="300" height="165" fill="#3D5A80"/><path d="M0 122H300V165H0Z" fill="#6B6358"/><g stroke="#E8A03C" stroke-width="2.4"><path d="M45 155 L68 22 L91 155 M52 115H84 M56 80H80 M20 42H150 M68 22V42"/></g><path d="M140 42V102" stroke="#222" stroke-width="1.5"/><rect x="126" y="102" width="28" height="18" fill="#D97706"/><rect x="190" y="100" width="34" height="50" fill="none" stroke="#00D4FF" stroke-width="1.4" stroke-dasharray="3 3"/><circle cx="207" cy="111" r="7" fill="#E8B48A"/><path d="M200 109a7 7 0 0 1 14 0Z" fill="#FFD43B"/><rect x="201" y="119" width="12" height="22" fill="#22C55E"/></svg>',
    '<svg viewBox="0 0 300 165" preserveAspectRatio="xMidYMid slice"><rect width="300" height="165" fill="#2C496E"/><path d="M0 125H300V165H0Z" fill="#63594D"/><rect x="35" y="80" width="80" height="48" fill="#8B7355"/><rect x="185" y="75" width="80" height="53" fill="#7A6A55"/><rect x="135" y="90" width="36" height="52" fill="none" stroke="#FF9F1C" stroke-width="1.8" stroke-dasharray="4 3"/><circle cx="153" cy="101" r="7" fill="#E8B48A"/><rect x="147" y="110" width="12" height="22" fill="#DC2626"/></svg>',
    '<svg viewBox="0 0 300 165" preserveAspectRatio="xMidYMid slice"><rect width="300" height="165" fill="#355473"/><rect x="25" y="40" width="250" height="85" fill="#6E7C86" opacity=".5"/><path d="M0 125H300V165H0Z" fill="#6B6358"/><g><circle cx="90" cy="98" r="6" fill="#E8B48A"/><path d="M83 96a7 7 0 0 1 14 0Z" fill="#FFD43B"/><rect x="84" y="105" width="12" height="22" fill="#F59E0B"/><circle cx="150" cy="99" r="6" fill="#E8B48A"/><path d="M143 97a7 7 0 0 1 14 0Z" fill="#FFD43B"/><rect x="144" y="106" width="12" height="21" fill="#F59E0B"/><circle cx="210" cy="98" r="6" fill="#E8B48A"/><path d="M203 96a7 7 0 0 1 14 0Z" fill="#FFD43B"/><rect x="204" y="105" width="12" height="22" fill="#F59E0B"/></g></svg>',
    '<svg viewBox="0 0 300 165" preserveAspectRatio="xMidYMid slice"><rect width="300" height="165" fill="#2A4266"/><path d="M0 120H300V165H0Z" fill="#5E5A52"/><g stroke="#4CA0FF" stroke-width="1.5" fill="none" opacity=".7"><path d="M120 155 L150 25 L180 155 M128 110H172 M134 75H166 M95 55H205 M150 25V55"/></g><rect x="205" y="98" width="34" height="48" fill="none" stroke="#00D4FF" stroke-width="1.4" stroke-dasharray="3 3"/><circle cx="222" cy="108" r="7" fill="#E8B48A"/><path d="M215 106a7 7 0 0 1 14 0Z" fill="#FFD43B"/><rect x="216" y="116" width="12" height="22" fill="#3B82F6"/></svg>'
  ];

  function boot() {
    S.initScreen({
      page: 'video', searchPlaceholder: '搜索点位 / 区域 / 设备…',
      onSearch: function (kw) { state.keyword = kw; state.page = 1; renderAll(); },
      onWs: function (p) { if (p && (p.type === 'ALERT' || p.type === 'ALERT_CONFIRM')) schedule(); }
    });
    renderFilter();
    load();
    setInterval(tickCells, 1000);
    setInterval(load, 30000);
  }
  function schedule() { clearTimeout(refTimer); refTimer = setTimeout(load, 600); }
  function tickCells() {
    var now = new Date(), t = S.pad(now.getHours()) + ':' + S.pad(now.getMinutes()) + ':' + S.pad(now.getSeconds());
    var els = document.querySelectorAll('.vgrid6 .rb');
    for (var i = 0; i < els.length; i++) if (els[i].getAttribute('data-static') !== '1') els[i].textContent = t;
  }

  function load() {
    Promise.all([S.api('/api/cameras'), S.api('/api/alerts?current=1&size=100&status=PENDING').catch(function () { return null; })]).then(function (res) {
      all = res[0] || [];
      pendingByCam = {};
      var recs = res[1] && res[1].records ? res[1].records : [];
      recs.forEach(function (a) { if (!pendingByCam[a.cameraId]) pendingByCam[a.cameraId] = a; });
      var totalPages = Math.max(1, Math.ceil(filtered().length / state.pageSize));
      if (state.page > totalPages) state.page = totalPages;
      renderAll();
    }).catch(function (e) { S.toast(e.message || '加载点位失败', 'error'); });
  }

  function filtered() {
    var k = state.keyword.toLowerCase();
    return all.filter(function (c) {
      if (k && ((c.name || '') + (c.code || '') + (c.area || '')).toLowerCase().indexOf(k) < 0) return false;
      if (state.area && c.area !== state.area) return false;
      if (state.pointType && c.pointType !== state.pointType) return false;
      if (state.protocol && c.protocol !== state.protocol) return false;
      if (state.online !== '' && String(c.online) !== state.online) return false;
      if (state.ai !== '' && String(c.aiEnabled) !== state.ai) return false;
      return true;
    });
  }
  function distinct(field) {
    var m = {};
    all.forEach(function (c) { if (c[field]) m[c[field]] = 1; });
    return Object.keys(m);
  }

  /* ---------- 筛选栏 ---------- */
  function renderFilter() {
    var el = document.querySelector('.filter');
    if (!el) return;
    var areas = distinct('area'), types = distinct('pointType'), protocols = distinct('protocol');
    function opts(base, arr, cur) {
      return base.concat(arr.map(function (x) { return [x, x]; }));
    }
    el.innerHTML =
      '<div class="field"><label>所属项目</label>' + S.sel('fProject', [['220kV 变电站新建工程', '220kV 变电站新建工程']], '220kV 变电站新建工程') + '</div>' +
      '<div class="field"><label>区域</label>' + S.sel('fArea', opts([['', '全部区域']], areas), state.area) + '</div>' +
      '<div class="field"><label>点位类型</label>' + S.sel('fPointType', opts([['', '全部类型']], types), state.pointType) + '</div>' +
      '<div class="field"><label>接入协议</label>' + S.sel('fProtocol', opts([['', '全部协议']], protocols), state.protocol) + '</div>' +
      '<div class="field"><label>在线状态</label>' + S.sel('fOnline', [['', '全部状态'], ['1', '在线'], ['0', '离线']], state.online) + '</div>' +
      '<div class="field"><label>AI分析</label>' + S.sel('fAi', [['', '全部'], ['1', '分析中'], ['0', '已暂停']], state.ai) + '</div>' +
      '<div style="margin-left:auto;display:flex;gap:8px">' +
      '<div class="btn btn-primary" id="btnSearch">查询</div>' +
      '<div class="btn btn-line" id="btnReset">重置</div>' +
      '<div class="btn btn-line" id="btnExport">导出台账</div>' +
      '<div class="btn btn-primary" id="btnAdd">＋ 新增点位</div></div>';
    ['fArea', 'fPointType', 'fProtocol', 'fOnline', 'fAi'].forEach(function (id) {
      var s = document.getElementById(id);
      if (!s) return;
      s.addEventListener('change', function () {
        state.area = S.val('fArea'); state.pointType = S.val('fPointType'); state.protocol = S.val('fProtocol');
        state.online = S.val('fOnline'); state.ai = S.val('fAi'); state.page = 1; renderAll();
      });
    });
    document.getElementById('btnSearch').addEventListener('click', function () {
      state.area = S.val('fArea'); state.pointType = S.val('fPointType'); state.protocol = S.val('fProtocol');
      state.online = S.val('fOnline'); state.ai = S.val('fAi'); state.page = 1; renderAll();
      S.toast('已按条件筛选点位（共 ' + filtered().length + ' 个）', 'ok');
    });
    document.getElementById('btnReset').addEventListener('click', function () {
      state = { keyword: '', area: '', pointType: '', protocol: '', online: '', ai: '', page: 1, pageSize: 5, selectedId: null };
      var inp = document.querySelector('.top-search input'); if (inp) inp.value = '';
      renderFilter(); renderAll(); S.toast('筛选条件已重置');
    });
    document.getElementById('btnExport').addEventListener('click', exportCsv);
    document.getElementById('btnAdd').addEventListener('click', function () { openForm(null); });
  }

  /* ---------- 统计卡片 ---------- */
  function renderStats() {
    var st = document.querySelectorAll('.stat-row .st');
    if (st.length < 5) return;
    var total = all.length;
    var online = all.filter(function (c) { return c.online === 1; }).length;
    var ai = all.filter(function (c) { return c.aiEnabled === 1; }).length;
    var bad = all.filter(function (c) { return c.quality && c.quality !== '正常'; }).length;
    var set = function (i, v, unit) { var el = st[i].querySelector('.v'); if (el) el.innerHTML = v + '<small>' + unit + '</small>'; };
    set(0, total, '个'); set(1, online, '个'); set(2, S.pad(total - online), '个'); set(3, ai, '个'); set(4, S.pad(bad), '处');
  }

  /* ---------- 点位分组树 ---------- */
  function renderTree() {
    var tree = document.querySelector('.tree');
    if (!tree) return;
    var areas = distinct('area'), protocols = distinct('protocol');
    var html = '<div class="t">点位分组（按区域 / 接入协议）</div>';
    html += '<div class="tnode' + (!state.area && !state.protocol ? ' on' : '') + '" data-kind="all"><span class="arw"></span>全部点位<span class="cnt">' + all.length + '</span></div>';
    areas.forEach(function (a) {
      var cnt = all.filter(function (c) { return c.area === a; }).length;
      html += '<div class="tnode' + (state.area === a && !state.protocol ? ' on' : '') + '" data-kind="area" data-val="' + S.esc(a) + '"><span class="arw"></span>' + S.esc(a) + '<span class="cnt">' + cnt + '</span></div>';
    });
    html += '<div class="t" style="margin-top:12px">按接入协议</div>';
    protocols.forEach(function (p) {
      var cnt = all.filter(function (c) { return c.protocol === p; }).length;
      html += '<div class="tnode sub' + (state.protocol === p ? ' on' : '') + '" data-kind="protocol" data-val="' + S.esc(p) + '">' + S.esc(p) + '<span class="cnt">' + cnt + '</span></div>';
    });
    tree.innerHTML = html;
    Array.prototype.forEach.call(tree.querySelectorAll('.tnode'), function (node) {
      node.addEventListener('click', function () {
        var kind = node.getAttribute('data-kind');
        if (kind === 'all') { state.area = ''; state.protocol = ''; }
        else if (kind === 'area') { state.area = state.area === node.getAttribute('data-val') ? '' : node.getAttribute('data-val'); state.protocol = ''; }
        else { state.protocol = state.protocol === node.getAttribute('data-val') ? '' : node.getAttribute('data-val'); state.area = ''; }
        state.page = 1;
        document.getElementById('fArea').value = state.area;
        document.getElementById('fProtocol').value = state.protocol;
        renderAll();
      });
    });
  }

  /* ---------- 实时预览宫格 ---------- */
  function renderGrid() {
    var grid = document.querySelector('.vgrid6');
    if (!grid) return;
    var list = filtered();
    if (!list.length) {
      grid.innerHTML = '<div class="vc" style="grid-column:1 / -1;display:flex;align-items:center;justify-content:center;background:#E9EEF5;border-color:#D8E1EE"><div style="text-align:center;color:#8A97AD"><div style="font-size:13px;font-weight:600;color:#5B6B84">暂无符合条件的点位</div><div style="font-size:11px;margin-top:4px">请调整筛选条件后重试</div></div></div>';
      return;
    }
    var cells = list.slice(0, 6).map(function (c, i) {
      var sel = state.selectedId === c.id ? ';box-shadow:0 0 0 2px #165DFF' : '';
      if (c.online === 1) {
        var pending = pendingByCam[c.id];
        var rt = pending
          ? '<div class="rt" style="background:#F53F3F">AI 告警</div>'
          : '<div class="rt">' + S.esc(c.protocol || 'RTSP') + '</div>';
        return '<div class="vc" data-id="' + c.id + '" style="cursor:pointer' + sel + '">' + SCENES[(c.id || i) % SCENES.length] +
          '<div class="lb"><span class="rec"></span>' + S.esc(c.name) + '</div>' + rt + '<div class="rb"></div></div>';
      }
      return '<div class="vc" data-id="' + c.id + '" style="display:flex;align-items:center;justify-content:center;background:#E9EEF5;border-color:#D8E1EE;cursor:pointer' + sel + '">' +
        '<div style="text-align:center;color:#8A97AD"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#A5B2C6" stroke-width="1.6" style="margin-bottom:6px"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><path d="M12 9v4M12 17h.01"/></svg>' +
        '<div style="font-size:12px;font-weight:600;color:#5B6B84">点位离线</div><div style="font-size:10px;margin-top:3px">' + S.esc(c.name) + ' · 待恢复</div></div>' +
        '<div class="lb" style="background:rgba(90,100,115,.8)"><span class="rec off"></span>' + S.esc(c.name) + '</div><div class="rt" style="background:#8A97AD">离线</div></div>';
    }).join('');
    grid.innerHTML = cells;
    Array.prototype.forEach.call(grid.querySelectorAll('.vc[data-id]'), function (cell) {
      cell.addEventListener('click', function () { selectCamera(Number(cell.getAttribute('data-id')), true); });
    });
  }

  /* ---------- 点位台账 ---------- */
  function renderTable() {
    var list = filtered();
    var total = list.length;
    var pages = Math.max(1, Math.ceil(total / state.pageSize));
    if (state.page > pages) state.page = pages;
    var start = (state.page - 1) * state.pageSize;
    var rows = list.slice(start, start + state.pageSize);
    var tbody = document.querySelector('.tb-wrap tbody');
    var sub = document.querySelector('.vpanel') ? null : null;
    if (tbody) {
      tbody.innerHTML = rows.map(function (c) {
        var online = c.online === 1;
        var quality = c.quality || '正常';
        var qHtml = quality === '正常' ? '正常' : '<span style="color:#FF7D00">' + S.esc(quality) + '</span>';
        var ops = online
          ? '<span class="link" data-act="view" data-id="' + c.id + '">查看</span><span class="link" data-act="ptz" data-id="' + c.id + '">云台</span><span class="link" data-act="replay" data-id="' + c.id + '">回放</span><span class="link" data-act="config" data-id="' + c.id + '">配置</span>'
          : '<span class="link" data-act="view" data-id="' + c.id + '">查看</span><span class="link danger" data-act="ops" data-id="' + c.id + '">运维告警</span><span class="link" data-act="config" data-id="' + c.id + '">配置</span>';
        return '<tr' + (state.selectedId === c.id ? ' class="sel-row"' : '') + ' data-row="' + c.id + '">' +
          '<td><b>' + S.esc(c.name) + '</b></td>' +
          '<td>' + S.esc(c.area || '—') + '</td>' +
          '<td>' + S.esc(c.protocol || '—') + '</td>' +
          '<td>' + (online ? '<span class="tag green"><span class="i"></span>在线</span>' : '<span class="tag red"><span class="i"></span>离线</span>') + '</td>' +
          '<td>' + qHtml + '</td>' +
          '<td>' + (c.aiEnabled === 1 ? '<span class="tag blue">分析中</span>' : '<span class="tag gray">已暂停</span>') + '</td>' +
          '<td class="mono">' + S.fmtTime(c.lastOnline || c.updatedAt || c.createdAt) + '</td>' +
          '<td>' + ops + '</td></tr>';
      }).join('') || '<tr><td colspan="8" style="text-align:center;color:#96A3B8;height:120px">暂无点位数据</td></tr>';
    }
    // 卡片副标题与分页
    var tableCard = document.querySelector('.tb-wrap').closest('.card');
    if (tableCard) {
      var hdSub = tableCard.querySelector('.card-hd .sub');
      if (hdSub) hdSub.textContent = '共 ' + all.length + ' 条 · 当前第 ' + state.page + ' 页';
    }
    var pager = tableCard ? tableCard.querySelector('.pager') : null;
    if (pager) {
      var from = total ? start + 1 : 0, to = Math.min(total, start + state.pageSize);
      var nums = '';
      var maxBtn = 5;
      var first = Math.max(1, Math.min(state.page - 2, pages - maxBtn + 1));
      for (var p = first; p <= Math.min(pages, first + maxBtn - 1); p++) {
        nums += '<span data-page="' + p + '" class="' + (p === state.page ? 'on' : '') + '" style="cursor:pointer">' + p + '</span>';
      }
      pager.innerHTML = '<span>显示 ' + from + '-' + to + ' 条，共 ' + total + ' 条</span>' +
        '<div class="pg-num"><span data-page="' + Math.max(1, state.page - 1) + '" style="cursor:pointer">‹</span>' + nums +
        '<span data-page="' + Math.min(pages, state.page + 1) + '" style="cursor:pointer">›</span></div>';
      Array.prototype.forEach.call(pager.querySelectorAll('[data-page]'), function (b) {
        b.addEventListener('click', function () { state.page = Number(b.getAttribute('data-page')); renderTable(); });
      });
    }
  }

  function bindTable() {
    var tbody = document.querySelector('.tb-wrap tbody');
    if (!tbody || tbody.dataset.bound) return;
    tbody.dataset.bound = '1';
    tbody.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!t) {
        var tr = e.target.closest ? e.target.closest('tr[data-row]') : null;
        if (tr) selectCamera(Number(tr.getAttribute('data-row')), false);
        return;
      }
      var id = Number(t.getAttribute('data-id'));
      var cam = byId(id);
      if (!cam) return;
      var act = t.getAttribute('data-act');
      if (act === 'view') selectCamera(id, true);
      else if (act === 'ptz') S.toast('已向「' + cam.name + '」下发云台控制指令（演示）', 'ok');
      else if (act === 'replay') S.toast('正在调取「' + cam.name + '」近 30 分钟录像回放（演示）');
      else if (act === 'ops') S.toast('运维告警已通知：' + cam.name + ' 网络中断，请安排现场排查', 'warn');
      else if (act === 'config') openForm(cam);
    });
  }

  function byId(id) { for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i]; return null; }

  function selectCamera(id, switchPage) {
    state.selectedId = id;
    var cam = byId(id);
    if (switchPage) {
      // 若点位不在当前页，跳到其所在页
      var list = filtered(), idx = -1;
      for (var i = 0; i < list.length; i++) if (list[i].id === id) { idx = i; break; }
      if (idx >= 0) state.page = Math.floor(idx / state.pageSize) + 1;
    }
    renderGrid(); renderTable();
    if (cam) S.toast('已选中点位：' + cam.name + '（' + (cam.protocol || '—') + '）');
  }

  /* ---------- 新增 / 编辑点位 ---------- */
  function openForm(cam) {
    var isEdit = !!cam;
    var c = cam || { name: '', code: '', area: '', pointType: '', protocol: 'RTSP', online: 1, aiEnabled: 1, quality: '正常', rtspUrl: '' };
    var html =
      '<div class="ui-field"><label>点位名称 <span style="color:#F53F3F">*</span></label><input class="ui-input" id="mName" value="' + S.esc(c.name) + '" placeholder="如：主变区 B-06"></div>' +
      '<div class="ui-grid2"><div class="ui-field"><label>点位编码</label><input class="ui-input" id="mCode" value="' + S.esc(c.code || '') + '" placeholder="如：CAM-B06"></div>' +
      '<div class="ui-field"><label>所属区域 <span style="color:#F53F3F">*</span></label><input class="ui-input" id="mArea" value="' + S.esc(c.area || '') + '" list="areaList" placeholder="如：高处作业面">' +
      '<datalist id="areaList">' + distinct('area').map(function (a) { return '<option value="' + S.esc(a) + '">'; }).join('') + '</datalist></div></div>' +
      '<div class="ui-grid2"><div class="ui-field"><label>点位类型</label><input class="ui-input" id="mPointType" value="' + S.esc(c.pointType || '') + '" placeholder="如：高处作业"></div>' +
      '<div class="ui-field"><label>接入协议</label><select class="ui-input" id="mProtocol">' +
      ['RTSP', 'GB28181', 'ONVIF', 'RTMP'].map(function (p) { return '<option' + (p === (c.protocol || 'RTSP') ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="ui-grid2"><div class="ui-field"><label>在线状态</label><select class="ui-input" id="mOnline"><option value="1"' + (c.online === 1 ? ' selected' : '') + '>在线</option><option value="0"' + (c.online === 0 ? ' selected' : '') + '>离线</option></select></div>' +
      '<div class="ui-field"><label>AI 分析</label><select class="ui-input" id="mAi"><option value="1"' + (c.aiEnabled === 1 ? ' selected' : '') + '>开启分析</option><option value="0"' + (c.aiEnabled === 0 ? ' selected' : '') + '>暂停分析</option></select></div></div>' +
      '<div class="ui-grid2"><div class="ui-field"><label>视频质量</label><select class="ui-input" id="mQuality">' +
      ['正常', '角度偏移', '画面遮挡', '离线'].map(function (q) { return '<option' + (q === (c.quality || '正常') ? ' selected' : '') + '>' + q + '</option>'; }).join('') + '</select></div>' +
      '<div class="ui-field"><label>取流地址</label><input class="ui-input" id="mRtsp" value="' + S.esc(c.rtspUrl || '') + '" placeholder="rtsp://127.0.0.1:554/live/CAM-B06"></div></div>' +
      (isEdit ? '<div style="text-align:right;margin-top:2px"><span class="link danger" id="btnDelCam">删除该点位</span></div>' : '');
    S.modal({
      title: isEdit ? '编辑点位 · ' + c.name : '新增视频点位',
      width: 560, html: html, okText: isEdit ? '保存修改' : '确认新增',
      onOk: function (mask) {
        var name = S.val('mName').trim(), area = S.val('mArea').trim();
        if (!name) { S.toast('请填写点位名称', 'warn'); return false; }
        if (!area) { S.toast('请填写所属区域', 'warn'); return false; }
        var payload = {
          name: name, code: S.val('mCode').trim() || ('CAM-' + Date.now().toString().slice(-5)),
          area: area, pointType: S.val('mPointType').trim() || area,
          protocol: S.val('mProtocol'), online: Number(S.val('mOnline')), aiEnabled: Number(S.val('mAi')),
          quality: S.val('mQuality'), rtspUrl: S.val('mRtsp').trim() || ('rtsp://127.0.0.1:554/live/' + area)
        };
        var req = isEdit ? S.api('/api/cameras/' + c.id, { method: 'PUT', body: payload }) : S.api('/api/cameras', { method: 'POST', body: payload });
        req.then(function () {
          S.toast(isEdit ? '点位已更新' : '点位已新增并接入台账', 'ok');
          load();
        }).catch(function (e) { S.toast(e.message || '保存失败', 'error'); });
        return true;
      },
      onOpen: function (mask, close) {
        var del = mask.querySelector('#btnDelCam');
        if (del) del.addEventListener('click', function () {
          close();
          S.modal({
            title: '删除点位确认', width: 400, okText: '确认删除',
            html: '确定要删除点位「<b>' + S.esc(c.name) + '</b>」吗？删除后该点位将从视频接入台账中移除。',
            onOk: function () {
              S.api('/api/cameras/' + c.id, { method: 'DELETE' }).then(function () {
                S.toast('点位已删除', 'ok');
                if (state.selectedId === c.id) state.selectedId = null;
                load();
              }).catch(function (e) { S.toast(e.message || '删除失败', 'error'); });
            }
          });
        });
      }
    });
  }

  /* ---------- 导出台账 ---------- */
  function exportCsv() {
    var list = filtered();
    if (!list.length) { S.toast('当前筛选条件下没有可导出的点位', 'warn'); return; }
    var head = ['点位名称', '点位编码', '所属区域', '点位类型', '接入协议', '在线状态', '视频质量', 'AI分析', '最后在线时间', '取流地址'];
    var lines = [head.map(S.csvCell).join(',')];
    list.forEach(function (c) {
      lines.push([c.name, c.code, c.area, c.pointType, c.protocol, c.online === 1 ? '在线' : '离线', c.quality || '正常',
        c.aiEnabled === 1 ? '分析中' : '已暂停', S.fmtFull(c.lastOnline), c.rtspUrl].map(S.csvCell).join(','));
    });
    S.download('视频点位台账_' + new Date().toISOString().slice(0, 10) + '.csv', lines.join('\r\n'));
    S.toast('已导出 ' + list.length + ' 条点位台账', 'ok');
  }

  function renderAll() { renderStats(); renderTree(); renderGrid(); renderTable(); bindTable(); }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
