/* 用户与角色 - 对接 /api/users（列表/新增/编辑/重置密码/启停/删除）与 /api/teams */
(function () {
  var S = window.Site;
  var ROLE_DESC = {
    ADMIN: '维护用户与角色、系统参数，拥有全部模块的查看与操作权限。',
    OWNER: '查看全局监管态势与统计分析，审阅 AI 研判建议与闭环率。',
    MANAGER: '管理视频点位接入、确认违章告警、派发并跟踪整改工单。',
    SUPERVISOR: '确认告警、复核整改举证、催办超时工单，把控整改质量。',
    REGULATOR: '查看大屏、统计分析与告警流水，监督隐患闭环率。',
    WORKER: '接收工单、提交整改举证，配合安全员复核。'
  };
  var ROLE_TAG = { ADMIN: 'red', OWNER: 'blue', MANAGER: 'orange', SUPERVISOR: 'green', REGULATOR: 'gray', WORKER: 'blue' };
  var state = { users: [], teams: [], kw: '' };

  function $(id) { return document.getElementById(id); }

  function boot() {
    S.initScreen({
      page: 'users',
      searchPlaceholder: '搜索账号 / 姓名 / 角色…',
      onSearch: function (kw) { state.kw = (kw || '').toLowerCase(); renderTable(); }
    });
    $('btnAddUser').addEventListener('click', function () { openForm(null); });
    $('userBody').addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!t) return;
      var id = t.getAttribute('data-id'), act = t.getAttribute('data-act');
      var user = byId(id);
      if (!user) return;
      if (act === 'edit') openForm(user);
      else if (act === 'pwd') resetPwd(user);
      else if (act === 'toggle') toggle(user);
      else if (act === 'del') remove(user);
    });
    renderRoles();
    load();
  }

  function byId(id) { var r = null; state.users.forEach(function (u) { if (String(u.id) === String(id)) r = u; }); return r; }
  function teamName(id) {
    if (!id) return '—';
    var n = null;
    state.teams.forEach(function (t) { if (t.id === id) n = t.name; });
    return n || '—';
  }

  function load() {
    return Promise.all([S.api('/api/users'), S.api('/api/teams')]).then(function (res) {
      state.users = res[0] || [];
      state.teams = res[1] || [];
      renderStats();
      renderTable();
    }).catch(function (e) { S.toast(e.message || '用户数据加载失败', 'error'); });
  }

  function renderStats() {
    var all = state.users;
    var active = all.filter(function (u) { return u.status === 1 || u.status === null || u.status === undefined; }).length;
    $('uTotal').innerHTML = all.length + '<small>个</small>';
    $('uActive').innerHTML = active + '<small>个</small>';
    $('uActiveSub').textContent = '停用 ' + (all.length - active) + ' 个';
    var me = S.currentUser();
    $('uMe').textContent = me.username || '—';
    $('uMeSub').textContent = (S.ROLE_LABEL[me.role] || me.role || '') + ' · ' + (me.realName || '');
  }

  function renderRoles() {
    var me = S.currentUser();
    var keys = ['ADMIN', 'OWNER', 'MANAGER', 'SUPERVISOR', 'REGULATOR', 'WORKER'];
    var count = {};
    state.users.forEach(function (u) { count[u.role] = (count[u.role] || 0) + 1; });
    $('roleList').innerHTML = keys.map(function (k) {
      return '<div class="role' + (me.role === k ? ' cur' : '') + '">' +
        '<div class="hd"><span class="tag ' + (ROLE_TAG[k] || 'gray') + '" style="height:20px">' + S.esc(S.ROLE_LABEL[k] || k) + '</span>' +
        '<span class="code">' + k + ' · ' + (count[k] || 0) + ' 人</span></div>' +
        '<div class="ds">' + S.esc(ROLE_DESC[k] || '') + '</div>' +
        (me.role === k ? '<div class="cur-tag" style="margin-top:5px">● 当前登录角色</div>' : '') + '</div>';
    }).join('');
  }

  function renderTable() {
    var list = state.users.filter(function (u) {
      if (!state.kw) return true;
      var s = ((u.username || '') + ' ' + (u.realName || '') + ' ' + (S.ROLE_LABEL[u.role] || '') + ' ' + u.role + ' ' + teamName(u.teamId)).toLowerCase();
      return s.indexOf(state.kw) >= 0;
    });
    var body = $('userBody');
    if (!list.length) {
      body.innerHTML = '<tr><td colspan="8" style="text-align:center;color:#96A3B8;height:140px">暂无符合条件的用户</td></tr>';
    } else {
      body.innerHTML = list.map(function (u) {
        var on = u.status === 1 || u.status === null || u.status === undefined;
        var isMe = String(u.id) === String(S.currentUser().userId);
        return '<tr>' +
          '<td class="mono"><b>' + S.esc(u.username || '') + '</b>' + (isMe ? ' <span class="tag blue" style="height:18px;padding:0 5px">当前</span>' : '') + '</td>' +
          '<td>' + S.esc(u.realName || '—') + '</td>' +
          '<td><span class="tag ' + (ROLE_TAG[u.role] || 'gray') + '">' + S.esc(S.ROLE_LABEL[u.role] || u.role || '—') + '</span></td>' +
          '<td>' + S.esc(teamName(u.teamId)) + '</td>' +
          '<td class="mono">' + S.esc(u.phone || '—') + '</td>' +
          '<td><span class="tag ' + (on ? 'green' : 'gray') + '">' + (on ? '启用' : '停用') + '</span></td>' +
          '<td class="mono">' + S.fmtMD(u.createdAt) + '</td>' +
          '<td><span class="link" data-act="edit" data-id="' + u.id + '">编辑</span>' +
          '<span class="link" data-act="pwd" data-id="' + u.id + '">重置密码</span>' +
          '<span class="link' + (on ? ' danger' : '') + '" data-act="toggle" data-id="' + u.id + '">' + (on ? '停用' : '启用') + '</span>' +
          (u.username === 'admin' ? '' : '<span class="link danger" data-act="del" data-id="' + u.id + '">删除</span>') +
          '</td></tr>';
      }).join('');
    }
    $('uInfo').textContent = '共 ' + list.length + ' 个用户' + (list.length !== state.users.length ? '（共 ' + state.users.length + ' 个）' : '');
    renderRoles();
  }

  function roleOptions(cur) {
    return ['ADMIN', 'OWNER', 'MANAGER', 'SUPERVISOR', 'REGULATOR', 'WORKER'].map(function (k) {
      return '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + S.esc(S.ROLE_LABEL[k] || k) + '</option>';
    }).join('');
  }
  function teamOptions(cur) {
    return '<option value="">未绑定班组</option>' + state.teams.map(function (t) {
      return '<option value="' + t.id + '"' + (String(t.id) === String(cur) ? ' selected' : '') + '>' + S.esc(t.name) + '</option>';
    }).join('');
  }

  function openForm(user) {
    var isEdit = !!user;
    var u = user || { username: '', realName: '', role: 'WORKER', teamId: null, phone: '', status: 1 };
    var html =
      '<div class="ui-grid2"><div class="ui-field"><label>登录账号 <span style="color:#F53F3F">*</span></label>' +
      '<input class="ui-input" id="fUsername" value="' + S.esc(u.username || '') + '" placeholder="如：worker02"' + (isEdit ? ' disabled style="background:#F5F7FA;color:#96A3B8"' : '') + '></div>' +
      '<div class="ui-field"><label>姓名 <span style="color:#F53F3F">*</span></label><input class="ui-input" id="fRealName" value="' + S.esc(u.realName || '') + '" placeholder="如：陈安全"></div></div>' +
      '<div class="ui-grid2"><div class="ui-field"><label>角色 <span style="color:#F53F3F">*</span></label><select class="ui-input" id="fRole">' + roleOptions(u.role) + '</select></div>' +
      '<div class="ui-field"><label>所属班组</label><select class="ui-input" id="fTeam">' + teamOptions(u.teamId) + '</select></div></div>' +
      '<div class="ui-grid2"><div class="ui-field"><label>手机号</label><input class="ui-input" id="fPhone" value="' + S.esc(u.phone || '') + '" placeholder="11 位手机号"></div>' +
      '<div class="ui-field"><label>账号状态</label><select class="ui-input" id="fStatus"><option value="1"' + (u.status !== 0 ? ' selected' : '') + '>启用</option><option value="0"' + (u.status === 0 ? ' selected' : '') + '>停用</option></select></div></div>' +
      '<div class="ui-field"><label>登录密码 ' + (isEdit ? '<span style="color:#96A3B8;font-weight:400">（留空则不修改）</span>' : '<span style="color:#F53F3F">*</span>') + '</label>' +
      '<input class="ui-input" id="fPwd" type="password" placeholder="' + (isEdit ? '不修改请留空' : '不少于 6 位') + '" autocomplete="new-password"></div>';
    S.modal({
      title: isEdit ? '编辑用户 · ' + (u.realName || u.username) : '新增系统用户',
      width: 560, html: html, okText: isEdit ? '保存修改' : '确认新增',
      onOk: function () {
        var username = (isEdit ? u.username : S.val('fUsername')).trim();
        var realName = S.val('fRealName').trim();
        var pwd = S.val('fPwd');
        if (!isEdit && !/^[A-Za-z0-9_]{3,20}$/.test(username)) { S.toast('登录账号需为 3-20 位字母、数字或下划线', 'warn'); return false; }
        if (!realName) { S.toast('请填写姓名', 'warn'); return false; }
        if (!isEdit && (!pwd || pwd.length < 6)) { S.toast('初始密码不少于 6 位', 'warn'); return false; }
        if (isEdit && pwd && pwd.length < 6) { S.toast('新密码不少于 6 位', 'warn'); return false; }
        var phone = S.val('fPhone').trim();
        if (phone && !/^1\d{10}$/.test(phone)) { S.toast('手机号格式不正确（11 位数字）', 'warn'); return false; }
        var teamId = S.val('fTeam');
        var payload = {
          username: username, realName: realName, role: S.val('fRole'),
          teamId: teamId ? Number(teamId) : null, phone: phone || null, status: Number(S.val('fStatus'))
        };
        if (pwd) payload.password = pwd;
        var req = isEdit ? S.api('/api/users/' + u.id, { method: 'PUT', body: payload }) : S.api('/api/users', { method: 'POST', body: payload });
        req.then(function () {
          S.toast(isEdit ? '用户信息已更新' : '用户已创建，可使用新账号登录', 'ok');
          load();
        }).catch(function (e) { S.toast(e.message || '保存失败', 'error'); });
        return true;
      }
    });
  }

  function resetPwd(user) {
    S.modal({
      title: '重置密码 · ' + (user.realName || user.username), width: 400, okText: '确认重置',
      html: '<div class="ui-field"><label>新密码 <span style="color:#F53F3F">*</span></label><input class="ui-input" id="rpPwd" type="password" placeholder="不少于 6 位" autocomplete="new-password"></div>' +
        '<div style="font-size:11px;color:#96A3B8">重置后原密码立即失效，请通知本人使用新密码登录。</div>',
      onOk: function () {
        var p = S.val('rpPwd');
        if (!p || p.length < 6) { S.toast('新密码不少于 6 位', 'warn'); return false; }
        S.api('/api/users/' + user.id, { method: 'PUT', body: { password: p } }).then(function () {
          S.toast('已重置「' + (user.realName || user.username) + '」的登录密码', 'ok');
        }).catch(function (e) { S.toast(e.message || '重置失败', 'error'); });
      }
    });
  }

  function toggle(user) {
    var on = user.status === 1 || user.status === null || user.status === undefined;
    var next = on ? 0 : 1;
    if (on && String(user.id) === String(S.currentUser().userId)) { S.toast('不能停用当前登录账号', 'warn'); return; }
    S.api('/api/users/' + user.id, { method: 'PUT', body: { status: next } }).then(function () {
      S.toast(on ? '账号已停用，将无法登录' : '账号已启用', 'ok');
      load();
    }).catch(function (e) { S.toast(e.message || '操作失败', 'error'); });
  }

  function remove(user) {
    S.modal({
      title: '删除用户确认', width: 400, okText: '确认删除',
      html: '确定删除用户「<b>' + S.esc(user.realName || user.username) + '</b>（' + S.esc(user.username) + '）」吗？删除后该账号无法登录，历史操作日志保留。',
      onOk: function () {
        S.api('/api/users/' + user.id, { method: 'DELETE' }).then(function () {
          S.toast('用户已删除', 'ok');
          load();
        }).catch(function (e) { S.toast(e.message || '删除失败', 'error'); });
      }
    });
  }

  boot();
})();
