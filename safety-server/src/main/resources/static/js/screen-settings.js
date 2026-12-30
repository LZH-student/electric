/* 系统参数配置 - 识别规则 /api/rules、知识库 /api/knowledge/docs、班组 /api/teams 的增删改查 */
(function () {
  var S = window.Site;
  var state = { tab: 'rules', rules: [], docs: [], teams: [], kw: '' };
  var LEVELS = [['MAJOR', '重大'], ['SERIOUS', '严重'], ['GENERAL', '一般']];
  var DOC_CATS = ['安规条文', '事故案例', '整改标准', '典型违章', '作业票管理'];

  function $(id) { return document.getElementById(id); }
  function lvTag(l) {
    var m = { MAJOR: ['red', '重大'], SERIOUS: ['orange', '严重'], GENERAL: ['blue', '一般'] };
    var x = m[l] || ['gray', l];
    return '<span class="tag ' + x[0] + '">' + x[1] + '</span>';
  }

  function boot() {
    S.initScreen({
      page: 'settings',
      searchPlaceholder: '搜索规则 / 知识条目 / 班组…',
      onSearch: function (kw) { state.kw = (kw || '').toLowerCase(); renderTable(); }
    });
    document.querySelectorAll('#tabs .tab').forEach(function (t) {
      t.addEventListener('click', function () { switchTab(t.getAttribute('data-tab')); });
    });
    $('btnAdd').addEventListener('click', function () {
      if (state.tab === 'rules') ruleForm(null);
      else if (state.tab === 'docs') docForm(null);
      else teamForm(null);
    });
    $('btnReload').addEventListener('click', function () { load(true); });
    $('tbody').addEventListener('click', bodyClick);
    load();
  }

  function switchTab(tab) {
    state.tab = tab; state.kw = '';
    var inp = document.querySelector('.top-search input'); if (inp) inp.value = '';
    document.querySelectorAll('#tabs .tab').forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-tab') === tab); });
    $('btnAdd').textContent = tab === 'rules' ? '＋ 新增规则' : tab === 'docs' ? '＋ 新增知识' : '＋ 新增班组';
    renderTable();
  }

  function load(tip) {
    Promise.all([S.api('/api/rules'), S.api('/api/knowledge/docs'), S.api('/api/teams')]).then(function (res) {
      state.rules = res[0] || []; state.docs = res[1] || []; state.teams = res[2] || [];
      switchTab(state.tab);
      if (tip) S.toast('参数已刷新', 'ok');
    }).catch(function (e) { S.toast(e.message || '参数加载失败', 'error'); });
  }

  function renderTable() {
    var kw = state.kw, head = $('thead'), body = $('tbody'), sub = $('tabSub');
    if (state.tab === 'rules') {
      var rules = state.rules.filter(function (r) { return !kw || ((r.violationType || '') + ' ' + (r.area || '') + ' ' + (r.description || '')).toLowerCase().indexOf(kw) >= 0; });
      sub.textContent = '共 ' + state.rules.length + ' 条识别规则 · AI 检出后按阈值与级别生成告警';
      head.innerHTML = '<tr><th>违章类型</th><th>告警级别</th><th>置信度阈值</th><th>适用区域</th><th>识别说明</th><th>状态</th><th>操作</th></tr>';
      body.innerHTML = rules.length ? rules.map(function (r) {
        var on = r.enabled === 1 || r.enabled === true;
        return '<tr><td><b>' + S.esc(r.violationType || '') + '</b></td><td>' + lvTag(r.alarmLevel) + '</td>' +
          '<td class="mono" style="font-weight:700">' + (r.threshold === null || r.threshold === undefined ? '—' : Number(r.threshold).toFixed(2)) + '</td>' +
          '<td>' + S.esc(r.area || '全区域') + '</td>' +
          '<td><span class="ell" title="' + S.esc(r.description || '') + '">' + S.esc(r.description || '—') + '</span></td>' +
          '<td><span class="tag ' + (on ? 'green' : 'gray') + '">' + (on ? '已启用' : '已停用') + '</span></td>' +
          '<td><span class="link" data-act="edit" data-id="' + r.id + '">编辑</span>' +
          '<span class="link' + (on ? ' danger' : '') + '" data-act="toggle" data-id="' + r.id + '">' + (on ? '停用' : '启用') + '</span>' +
          '<span class="link danger" data-act="del" data-id="' + r.id + '">删除</span></td></tr>';
      }).join('') : '<tr><td colspan="7" style="text-align:center;color:#96A3B8;height:140px">暂无符合条件的识别规则</td></tr>';
      $('pgInfo').textContent = '共 ' + rules.length + ' 条规则' + (rules.length !== state.rules.length ? '（共 ' + state.rules.length + ' 条）' : '');
    } else if (state.tab === 'docs') {
      var docs = state.docs.filter(function (d) { return !kw || ((d.title || '') + ' ' + (d.category || '') + ' ' + (d.content || '')).toLowerCase().indexOf(kw) >= 0; });
      sub.textContent = '共 ' + state.docs.length + ' 篇知识文档 · 供 AI 安全研判 RAG 检索';
      head.innerHTML = '<tr><th>标题</th><th>分类</th><th>内容摘要</th><th>创建时间</th><th>操作</th></tr>';
      body.innerHTML = docs.length ? docs.map(function (d) {
        return '<tr><td><b>' + S.esc(d.title || '') + '</b></td>' +
          '<td><span class="tag blue">' + S.esc(d.category || '未分类') + '</span></td>' +
          '<td><span class="ell" title="' + S.esc(d.content || '') + '">' + S.esc(d.content || '') + '</span></td>' +
          '<td class="mono">' + S.fmtMD(d.createdAt) + '</td>' +
          '<td><span class="link" data-act="view" data-id="' + d.id + '">查看</span>' +
          '<span class="link" data-act="edit" data-id="' + d.id + '">编辑</span>' +
          '<span class="link danger" data-act="del" data-id="' + d.id + '">删除</span></td></tr>';
      }).join('') : '<tr><td colspan="5" style="text-align:center;color:#96A3B8;height:140px">暂无符合条件的知识文档</td></tr>';
      $('pgInfo').textContent = '共 ' + docs.length + ' 篇文档' + (docs.length !== state.docs.length ? '（共 ' + state.docs.length + ' 篇）' : '');
    } else {
      var teams = state.teams.filter(function (t) { return !kw || ((t.name || '') + ' ' + (t.unit || '') + ' ' + (t.leader || '')).toLowerCase().indexOf(kw) >= 0; });
      sub.textContent = '共 ' + state.teams.length + ' 个责任班组 · 用于工单派发与绩效统计';
      head.innerHTML = '<tr><th>班组名称</th><th>所属标段 / 单位</th><th>班组长</th><th>创建时间</th><th>操作</th></tr>';
      body.innerHTML = teams.length ? teams.map(function (t) {
        return '<tr><td><b>' + S.esc(t.name || '') + '</b></td><td>' + S.esc(t.unit || '—') + '</td><td>' + S.esc(t.leader || '—') + '</td>' +
          '<td class="mono">' + S.fmtMD(t.createdAt) + '</td>' +
          '<td><span class="link" data-act="edit" data-id="' + t.id + '">编辑</span>' +
          '<span class="link danger" data-act="del" data-id="' + t.id + '">删除</span></td></tr>';
      }).join('') : '<tr><td colspan="5" style="text-align:center;color:#96A3B8;height:140px">暂无符合条件的班组</td></tr>';
      $('pgInfo').textContent = '共 ' + teams.length + ' 个班组' + (teams.length !== state.teams.length ? '（共 ' + state.teams.length + ' 个）' : '');
    }
  }

  function pick(list, id) { var r = null; list.forEach(function (x) { if (String(x.id) === String(id)) r = x; }); return r; }

  function bodyClick(e) {
    var t = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!t) return;
    var id = t.getAttribute('data-id'), act = t.getAttribute('data-act');
    if (state.tab === 'rules') {
      var r = pick(state.rules, id); if (!r) return;
      if (act === 'edit') ruleForm(r);
      else if (act === 'toggle') toggleRule(r);
      else if (act === 'del') S.modal({
        title: '删除规则确认', width: 400, okText: '确认删除',
        html: '确定删除识别规则「<b>' + S.esc(r.violationType) + '</b>」吗？删除后 AI 检出该违章类型将不再生成告警。',
        onOk: function () {
          S.api('/api/rules/' + r.id, { method: 'DELETE' }).then(function () { S.toast('规则已删除', 'ok'); load(); })
            .catch(function (er) { S.toast(er.message || '删除失败', 'error'); });
        }
      });
    } else if (state.tab === 'docs') {
      var d = pick(state.docs, id); if (!d) return;
      if (act === 'view') S.modal({
        title: d.title || '知识文档', width: 560, footer: false,
        html: '<div style="margin-bottom:8px"><span class="tag blue">' + S.esc(d.category || '未分类') + '</span> <span style="font-size:11px;color:#96A3B8;margin-left:6px">创建于 ' + S.fmtFull(d.createdAt) + '</span></div>' +
          '<div style="font-size:12.5px;color:#1B2436;line-height:1.9;white-space:pre-wrap">' + S.esc(d.content || '') + '</div>'
      });
      else if (act === 'edit') docForm(d);
      else if (act === 'del') S.modal({
        title: '删除知识文档确认', width: 400, okText: '确认删除',
        html: '确定删除知识文档「<b>' + S.esc(d.title) + '</b>」吗？',
        onOk: function () {
          S.api('/api/knowledge/docs/' + d.id, { method: 'DELETE' }).then(function () { S.toast('知识文档已删除', 'ok'); load(); })
            .catch(function (er) { S.toast(er.message || '删除失败', 'error'); });
        }
      });
    } else {
      var tm = pick(state.teams, id); if (!tm) return;
      if (act === 'edit') teamForm(tm);
      else if (act === 'del') S.modal({
        title: '删除班组确认', width: 400, okText: '确认删除',
        html: '确定删除班组「<b>' + S.esc(tm.name) + '</b>」吗？已有工单仍保留原班组名称记录。',
        onOk: function () {
          S.api('/api/teams/' + tm.id, { method: 'DELETE' }).then(function () { S.toast('班组已删除', 'ok'); load(); })
            .catch(function (er) { S.toast(er.message || '删除失败', 'error'); });
        }
      });
    }
  }

  function toggleRule(r) {
    var next = (r.enabled === 1 || r.enabled === true) ? 0 : 1;
    S.api('/api/rules/' + r.id, { method: 'PUT', body: { enabled: next } }).then(function () {
      S.toast(next ? '规则已启用' : '规则已停用，该类型不再生成告警', 'ok');
      load();
    }).catch(function (e) { S.toast(e.message || '操作失败', 'error'); });
  }

  function ruleForm(r) {
    var isEdit = !!r, d = r || { violationType: '', alarmLevel: 'MAJOR', threshold: 0.85, area: '全区域', enabled: 1, description: 'AI 目标检测 + 姿态估计 + 大模型二次研判' };
    var html =
      '<div class="ui-grid2"><div class="ui-field"><label>违章类型 <span style="color:#F53F3F">*</span></label><input class="ui-input" id="rType" value="' + S.esc(d.violationType) + '" placeholder="如：未戴安全帽"></div>' +
      '<div class="ui-field"><label>告警级别 <span style="color:#F53F3F">*</span></label><select class="ui-input" id="rLevel">' +
      LEVELS.map(function (l) { return '<option value="' + l[0] + '"' + (l[0] === d.alarmLevel ? ' selected' : '') + '>' + l[1] + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="ui-grid2"><div class="ui-field"><label>置信度阈值（0-1）<span style="color:#F53F3F">*</span></label><input class="ui-input" id="rTh" type="number" min="0.3" max="0.99" step="0.01" value="' + (d.threshold === null || d.threshold === undefined ? 0.85 : Number(d.threshold)) + '"></div>' +
      '<div class="ui-field"><label>适用区域</label><input class="ui-input" id="rArea" value="' + S.esc(d.area || '全区域') + '" placeholder="如：高处作业面 / 全区域"></div></div>' +
      '<div class="ui-field"><label>状态</label><select class="ui-input" id="rEnabled"><option value="1"' + (d.enabled !== 0 ? ' selected' : '') + '>启用</option><option value="0"' + (d.enabled === 0 ? ' selected' : '') + '>停用</option></select></div>' +
      '<div class="ui-field"><label>识别说明</label><input class="ui-input" id="rDesc" value="' + S.esc(d.description || '') + '" placeholder="识别算法与研判方式说明"></div>';
    S.modal({
      title: isEdit ? '编辑识别规则 · ' + d.violationType : '新增识别规则', width: 560, html: html, okText: isEdit ? '保存修改' : '确认新增',
      onOk: function () {
        var type = S.val('rType').trim(), th = Number(S.val('rTh'));
        if (!type) { S.toast('请填写违章类型', 'warn'); return false; }
        if (!(th > 0 && th < 1)) { S.toast('置信度阈值需在 0 到 1 之间', 'warn'); return false; }
        var dup = false;
        state.rules.forEach(function (x) { if (x.violationType === type && (!isEdit || x.id !== d.id)) dup = true; });
        if (dup) { S.toast('该违章类型已存在识别规则', 'warn'); return false; }
        var payload = {
          violationType: type, alarmLevel: S.val('rLevel'), threshold: th,
          area: S.val('rArea').trim() || '全区域', enabled: Number(S.val('rEnabled')),
          description: S.val('rDesc').trim() || 'AI 目标检测 + 姿态估计 + 大模型二次研判'
        };
        var req = isEdit ? S.api('/api/rules/' + d.id, { method: 'PUT', body: payload }) : S.api('/api/rules', { method: 'POST', body: payload });
        req.then(function () { S.toast(isEdit ? '规则已更新' : '规则已新增并生效', 'ok'); load(); })
          .catch(function (e) { S.toast(e.message || '保存失败', 'error'); });
        return true;
      }
    });
  }

  function docForm(doc) {
    var isEdit = !!doc, d = doc || { title: '', category: '安规条文', content: '' };
    var html =
      '<div class="ui-grid2"><div class="ui-field"><label>文档标题 <span style="color:#F53F3F">*</span></label><input class="ui-input" id="dTitle" value="' + S.esc(d.title) + '" placeholder="如：安全带使用规范"></div>' +
      '<div class="ui-field"><label>分类 <span style="color:#F53F3F">*</span></label><select class="ui-input" id="dCat">' +
      DOC_CATS.map(function (c) { return '<option' + (c === d.category ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="ui-field"><label>文档内容 <span style="color:#F53F3F">*</span></label><textarea id="dContent" placeholder="输入条文、案例或整改标准正文…">' + S.esc(d.content) + '</textarea></div>' +
      '<div style="font-size:11px;color:#96A3B8">保存后立即进入知识库，AI 安全问答与研判将优先检索新文档。</div>';
    S.modal({
      title: isEdit ? '编辑知识文档' : '新增知识文档', width: 580, html: html, okText: isEdit ? '保存修改' : '确认新增',
      onOk: function () {
        var title = S.val('dTitle').trim(), content = S.val('dContent').trim();
        if (!title) { S.toast('请填写文档标题', 'warn'); return false; }
        if (!content) { S.toast('请填写文档内容', 'warn'); return false; }
        var payload = { title: title, category: S.val('dCat'), content: content };
        var req = isEdit ? S.api('/api/knowledge/docs/' + d.id, { method: 'PUT', body: payload }) : S.api('/api/knowledge/docs', { method: 'POST', body: payload });
        req.then(function () { S.toast(isEdit ? '知识文档已更新' : '知识文档已加入知识库', 'ok'); load(); })
          .catch(function (e) { S.toast(e.message || '保存失败', 'error'); });
        return true;
      }
    });
  }

  function teamForm(team) {
    var isEdit = !!team, t = team || { name: '', unit: '', leader: '' };
    var html =
      '<div class="ui-field"><label>班组名称 <span style="color:#F53F3F">*</span></label><input class="ui-input" id="tName" value="' + S.esc(t.name) + '" placeholder="如：土建施工班"></div>' +
      '<div class="ui-grid2"><div class="ui-field"><label>所属标段 / 单位</label><input class="ui-input" id="tUnit" value="' + S.esc(t.unit || '') + '" placeholder="如：施工一标段"></div>' +
      '<div class="ui-field"><label>班组长</label><input class="ui-input" id="tLeader" value="' + S.esc(t.leader || '') + '" placeholder="如：张伟"></div></div>';
    S.modal({
      title: isEdit ? '编辑班组 · ' + t.name : '新增班组', width: 480, html: html, okText: isEdit ? '保存修改' : '确认新增',
      onOk: function () {
        var name = S.val('tName').trim();
        if (!name) { S.toast('请填写班组名称', 'warn'); return false; }
        var dup = false;
        state.teams.forEach(function (x) { if (x.name === name && (!isEdit || x.id !== t.id)) dup = true; });
        if (dup) { S.toast('班组名称已存在', 'warn'); return false; }
        var payload = { name: name, unit: S.val('tUnit').trim(), leader: S.val('tLeader').trim() };
        var req = isEdit ? S.api('/api/teams/' + t.id, { method: 'PUT', body: payload }) : S.api('/api/teams', { method: 'POST', body: payload });
        req.then(function () { S.toast(isEdit ? '班组已更新' : '班组已新增', 'ok'); load(); })
          .catch(function (e) { S.toast(e.message || '保存失败', 'error'); });
        return true;
      }
    });
  }

  boot();
})();
