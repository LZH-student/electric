/* 电力施工现场AI安全监管平台 - 页面公共脚本（被各功能区页面内嵌 iframe 引用） */
(function () {
  'use strict';

  var TOKEN_KEY = 'safety_token';
  var USER_KEY = 'safety_user';
  var ROLE_LABEL = {
    ADMIN: '系统管理员', OWNER: '建设单位 / 业主项目部', MANAGER: '施工项目部',
    SUPERVISOR: '监理单位', REGULATOR: '安全监督机构', WORKER: '班组作业层'
  };
  var ROLE_USER = {
    ADMIN: ['admin', 'admin123'], OWNER: ['owner', '123456'], MANAGER: ['manager', '123456'],
    SUPERVISOR: ['supervisor', '123456'], REGULATOR: ['regulator', '123456'], WORKER: ['worker', '123456']
  };

  /* ---------------- 存储 ---------------- */
  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
  }
  function getUser() {
    try {
      var raw = localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function saveAuth(token, user, remember) {
    try {
      var s = remember ? localStorage : sessionStorage;
      var other = remember ? sessionStorage : localStorage;
      s.setItem(TOKEN_KEY, token); s.setItem(USER_KEY, JSON.stringify(user));
      other.removeItem(TOKEN_KEY); other.removeItem(USER_KEY);
    } catch (e) {}
  }
  function clearAuth() {
    try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); sessionStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(USER_KEY); } catch (e) {}
  }
  function goLogin() {
    try { (window.top || window).location.href = 'index.html'; } catch (e) { location.href = 'index.html'; }
  }

  /* ---------------- 接口 ---------------- */
  function api(path, options) {
    options = options || {};
    var headers = { 'Content-Type': 'application/json' };
    var token = getToken();
    if (token) headers.Authorization = 'Bearer ' + token;
    return fetch(path, {
      method: options.method || 'GET',
      headers: headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    }).then(function (resp) {
      return resp.json().catch(function () { return null; }).then(function (data) {
        if (resp.status === 401) { clearAuth(); goLogin(); throw new Error((data && data.message) || '登录已过期，请重新登录'); }
        if (!resp.ok || (data && data.code && data.code !== 200)) {
          throw new Error((data && data.message) || ('请求失败（' + resp.status + '）'));
        }
        return data ? data.data : null;
      });
    });
  }

  /* ---------------- 通用小工具 ---------------- */
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function parseDate(v) {
    if (!v) return null;
    if (v instanceof Date) return v;
    if (typeof v === 'number') return new Date(v);
    var d = new Date(String(v).replace(' ', 'T'));
    return isNaN(d.getTime()) ? null : d;
  }
  function fmtTime(v) { var d = parseDate(v); return d ? pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) : '—'; }
  function fmtHM(v) { var d = parseDate(v); return d ? pad(d.getHours()) + ':' + pad(d.getMinutes()) : '—'; }
  function fmtMD(v) { var d = parseDate(v); return d ? pad(d.getMonth() + 1) + '-' + pad(d.getDate()) : '—'; }
  function fmtMDHM(v) { var d = parseDate(v); return d ? fmtMD(d) + ' ' + fmtHM(d) : '—'; }
  function fmtFull(v) {
    var d = parseDate(v);
    if (!d) return '—';
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + fmtTime(d);
  }
  function sameDay(a, b) { return a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function withinDays(v, days) {
    var d = parseDate(v); if (!d) return false;
    var start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - (days - 1));
    return d.getTime() >= start.getTime();
  }
  function levelInfo(l) {
    if (l === 'MAJOR') return { t: '重大', c: 'red' };
    if (l === 'SERIOUS') return { t: '严重', c: 'orange' };
    return { t: '一般', c: 'blue' };
  }
  function levelLabel(l) { return levelInfo(l).t; }
  function alertStatusInfo(s) {
    if (s === 'PENDING') return { t: '待确认', c: 'orange' };
    if (s === 'CONFIRMED') return { t: '已确认', c: 'blue' };
    if (s === 'TRANSFERRED') return { t: '已转工单', c: 'green' };
    if (s === 'FALSE_ALARM') return { t: '误报', c: 'gray' };
    if (s === 'CLOSED') return { t: '已闭环', c: 'green' };
    return { t: s || '—', c: 'gray' };
  }
  function deadlineOf(o) {
    var d = parseDate(o.deadline);
    if (d) return d;
    var base = parseDate(o.createdAt) || new Date();
    return new Date(base.getTime() + ('HIGH' === o.priority ? 2 : 4) * 3600 * 1000);
  }
  function isOverdue(o) { return o.status !== 'CLOSED' && deadlineOf(o).getTime() < Date.now(); }
  function orderStatusInfo(o) {
    if (o.status === 'CLOSED') return { t: '已闭环', c: 'green' };
    if (isOverdue(o)) return { t: '超时督办', c: 'red' };
    if (o.status === 'PENDING') return { t: '已派单', c: 'orange' };
    if (o.status === 'PROCESSING') return { t: '整改中', c: 'blue' };
    if (o.status === 'REVIEWING') return { t: '待复核', c: 'blue' };
    return { t: o.status || '—', c: 'gray' };
  }
  function currentUser() {
    var u = getUser();
    return u ? u : { username: 'admin', realName: '系统管理员', role: 'ADMIN' };
  }

  /* ---------------- 轻提示 ---------------- */
  function toast(msg, type) {
    if (!document.body) return;
    var el = document.createElement('div');
    el.textContent = msg;
    var bg = type === 'error' ? '#F53F3F' : (type === 'warn' ? '#FF7D00' : (type === 'ok' ? '#00B42A' : '#165DFF'));
    el.style.cssText = 'position:fixed;left:50%;top:18px;transform:translate(-50%,-8px);z-index:99999;padding:9px 18px;' +
      'border-radius:8px;font-size:13px;font-weight:600;color:#fff;background:' + bg + ';' +
      'box-shadow:0 10px 28px rgba(8,24,60,.28);opacity:0;transition:all .2s;max-width:80%;text-align:center;pointer-events:none;';
    document.body.appendChild(el);
    requestAnimationFrame(function () { el.style.opacity = '1'; el.style.transform = 'translate(-50%,0)'; });
    setTimeout(function () {
      el.style.opacity = '0'; el.style.transform = 'translate(-50%,-8px)';
      setTimeout(function () { el.remove(); }, 240);
    }, 2300);
  }

  /* ---------------- 弹窗 ---------------- */
  function modal(opts) {
    var mask = document.createElement('div');
    mask.className = 'ui-mask';
    var width = opts.width || 480;
    var html = '<div class="ui-dialog" style="width:' + width + 'px">' +
      '<div class="ui-dialog-hd"><b>' + esc(opts.title || '') + '</b><span class="ui-close" data-close="1">✕</span></div>' +
      '<div class="ui-dialog-bd">' + (opts.html || '') + '</div>';
    if (opts.footer !== false) {
      html += '<div class="ui-dialog-ft">' +
        '<button type="button" class="btn btn-line" data-close="1">取消</button>' +
        '<button type="button" class="btn btn-primary" data-ok="1">' + esc(opts.okText || '确定') + '</button></div>';
    }
    html += '</div>';
    mask.innerHTML = html;
    document.body.appendChild(mask);
    function close() { mask.remove(); }
    mask.addEventListener('click', function (e) {
      if (e.target === mask || e.target.getAttribute('data-close')) close();
    });
    var okBtn = mask.querySelector('[data-ok]');
    if (okBtn) {
      okBtn.addEventListener('click', function () {
        var result = opts.onOk ? opts.onOk(mask, close) : true;
        if (result !== false) close();
      });
    }
    if (opts.onOpen) opts.onOpen(mask, close);
    return { el: mask, close: close };
  }

  /* ---------------- 下拉框 ---------------- */
  function sel(id, options, value) {
    var html = '<div class="sel"><select id="' + esc(id) + '">';
    for (var i = 0; i < options.length; i++) {
      var o = options[i];
      var v = Array.isArray(o) ? o[0] : o;
      var l = Array.isArray(o) ? o[1] : o;
      html += '<option value="' + esc(v) + '"' + (String(v) === String(value) ? ' selected' : '') + '>' + esc(l) + '</option>';
    }
    return html + '</select></div>';
  }
  function val(id) { var el = document.getElementById(id); return el ? el.value : ''; }

  /* ---------------- 下载 ---------------- */
  function download(filename, content, mime) {
    var blob = new Blob(['\ufeff' + content], { type: (mime || 'text/csv') + ';charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function csvCell(v) { return '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"'; }

  /* ---------------- 页面通信 ---------------- */
  function navigate(page, extra) {
    try { (window.top).postMessage({ source: 'safety-screen', type: 'navigate', page: page, extra: extra || null }, '*'); }
    catch (e) {}
  }
  function setBadge(index, count) {
    var items = document.querySelectorAll('.sidebar .nav-item');
    if (!items[index]) return;
    var badge = items[index].querySelector('.nav-badge');
    if (count > 0) {
      if (!badge) { badge = document.createElement('span'); badge.className = 'nav-badge'; items[index].appendChild(badge); }
      badge.textContent = count > 99 ? '99+' : count;
    } else if (badge) { badge.remove(); }
  }
  function updateBadges() {
    api('/api/alerts?current=1&size=1&status=PENDING').then(function (d) { setBadge(2, d ? d.total : 0); }).catch(function () {});
    api('/api/workorders/stats').then(function (s) { if (s) setBadge(3, Math.max(0, (s.total || 0) - (s.closed || 0))); }).catch(function () {});
  }

  /* ---------------- 注入公共样式 ---------------- */
  function injectStyle() {
    if (document.getElementById('ui-common-style')) return;
    var style = document.createElement('style');
    style.id = 'ui-common-style';
    style.textContent =
      '.sel select{border:0;background:transparent;width:100%;height:100%;font-size:12px;color:var(--text);font-family:inherit;appearance:none;-webkit-appearance:none;outline:none;cursor:pointer;padding:0}' +
      '.top-search input{border:0;background:transparent;outline:none;font-size:12px;color:var(--text);flex:1;min-width:0}' +
      '.ui-mask{position:fixed;inset:0;background:rgba(8,20,46,.48);z-index:99998;display:flex;align-items:center;justify-content:center}' +
      '.ui-dialog{background:#fff;border-radius:12px;box-shadow:0 24px 80px rgba(8,24,60,.32);overflow:hidden;max-width:94vw;max-height:88vh;display:flex;flex-direction:column}' +
      '.ui-dialog-hd{height:48px;display:flex;align-items:center;justify-content:space-between;padding:0 18px;border-bottom:1px solid var(--line);font-size:14px;flex-shrink:0}' +
      '.ui-dialog-bd{padding:16px 18px;overflow:auto;font-size:12px;color:var(--text-2);line-height:1.7}' +
      '.ui-dialog-ft{padding:12px 18px;border-top:1px solid var(--line);display:flex;justify-content:flex-end;gap:8px;flex-shrink:0}' +
      '.ui-close{cursor:pointer;color:var(--text-3);font-size:14px;padding:2px 4px}' +
      '.ui-field{margin-bottom:12px}.ui-field label{display:block;font-size:12px;font-weight:600;color:var(--text);margin-bottom:6px}' +
      '.ui-input{width:100%;height:36px;border:1px solid var(--line);border-radius:6px;padding:0 10px;font-size:12px;color:var(--text);background:#fff}' +
      'textarea.ui-input{height:84px;padding:8px 10px;resize:vertical;line-height:1.6}' +
      '.ui-grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}' +
      '.loading-dim{opacity:.55;pointer-events:none}';
    document.head.appendChild(style);
  }

  /* ---------------- 页面初始化 ---------------- */
  function initScreen(opts) {
    opts = opts || {};
    injectStyle();
    // 当前用户信息
    var u = currentUser();
    var nameEl = document.querySelector('.topbar .user-name');
    var roleEl = document.querySelector('.topbar .user-role');
    var avEl = document.querySelector('.topbar .avatar');
    if (nameEl) nameEl.textContent = u.realName || u.username || '用户';
    if (roleEl) roleEl.textContent = ROLE_LABEL[u.role] || u.role || '';
    if (avEl) avEl.textContent = (u.realName || '用').slice(0, 1);
    // 侧边栏导航（按菜单文字映射到模块 key）
    var NAV_KEYS = {
      '监管数据大屏': 'dashboard', '现场视频流接入': 'video', '违章行为识别': 'recognition', '告警工单闭环': 'workorder',
      '监管统计分析': 'statistics', 'AI安全研判': 'ai', '告警中心': 'alerts', '用户与角色': 'users', '系统参数配置': 'settings'
    };
    var items = document.querySelectorAll('.sidebar .nav-item');
    for (var i = 0; i < items.length; i++) {
      (function (item) {
        item.addEventListener('click', function () {
          // 菜单名解析：先剔除角标节点（如 6 / 99+），再去空格，避免数字角标干扰映射
          var clone = item.cloneNode(true);
          var badges = clone.querySelectorAll('.nav-badge');
          for (var b = badges.length - 1; b >= 0; b--) badges[b].parentNode.removeChild(badges[b]);
          var label = clone.textContent.replace(/\d+$/, '').replace(/\s+/g, '').trim();
          var key = NAV_KEYS[label];
          if (!key) { toast('该模块暂未开放', 'warn'); return; }
          if (key === opts.page) return;
          navigate(key);
        });
      })(items[i]);
    }
    // 顶栏搜索框
    var search = document.querySelector('.top-search');
    if (search && opts.onSearch) {
      var ph = opts.searchPlaceholder || '搜索…';
      search.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/></svg><input type="text" placeholder="' + esc(ph) + '">';
      var input = search.querySelector('input');
      var timer = null;
      input.addEventListener('input', function () {
        clearTimeout(timer);
        timer = setTimeout(function () { opts.onSearch(input.value.trim()); }, 260);
      });
    }
    // 顶栏图标按钮
    var icons = document.querySelectorAll('.topbar .icon-btn');
    for (var k = 0; k < icons.length; k++) {
      (function (btn) {
        btn.style.cursor = 'pointer';
        btn.addEventListener('click', function () {
          if (btn.querySelector('.dot')) navigate('recognition'); else toast('系统设置：当前为演示环境，无需修改', 'warn');
        });
      })(icons[k]);
    }
    // 子页面间消息（来自父页面：WebSocket 事件 / 跳转聚焦）
    window.addEventListener('message', function (e) {
      var d = e.data;
      if (!d) return;
      if (d.source === 'safety-ws' && opts.onWs) opts.onWs(d.payload);
      if (d.type === 'focus' && opts.onFocus) opts.onFocus(d.extra);
    });
    // 刷新角标
    updateBadges();
  }

  window.Site = {
    api: api, getToken: getToken, getUser: getUser, saveAuth: saveAuth, clearAuth: clearAuth, goLogin: goLogin,
    ROLE_LABEL: ROLE_LABEL, ROLE_USER: ROLE_USER,
    esc: esc, pad: pad, parseDate: parseDate, fmtTime: fmtTime, fmtHM: fmtHM, fmtMD: fmtMD, fmtMDHM: fmtMDHM,
    fmtFull: fmtFull, sameDay: sameDay, withinDays: withinDays,
    levelInfo: levelInfo, levelLabel: levelLabel, alertStatusInfo: alertStatusInfo, orderStatusInfo: orderStatusInfo,
    deadlineOf: deadlineOf, isOverdue: isOverdue, currentUser: currentUser,
    toast: toast, modal: modal, sel: sel, val: val, download: download, csvCell: csvCell,
    navigate: navigate, initScreen: initScreen, updateBadges: updateBadges
  };
})();
