/* AI 安全研判 - 对接 /api/ai/advice（列表/生成/采纳/驳回）与 /api/ai/chat 知识库问答 */
(function () {
  var S = window.Site;
  var TYPE = {
    RISK: { t: '风险研判', c: 'red' }, RECTIFY: { t: '整改建议', c: 'orange' },
    BRIEFING: { t: '班前交底', c: 'blue' }, QA: { t: '安规问答', c: 'gray' }
  };
  var STATUS = {
    PENDING: { t: '待决策', c: 'orange' }, ADOPTED: { t: '已采纳', c: 'green' }, REJECTED: { t: '已驳回', c: 'gray' }
  };
  var state = { list: [], kw: '', busy: false };

  function $(id) { return document.getElementById(id); }

  function boot() {
    S.initScreen({
      page: 'ai',
      searchPlaceholder: '搜索研判主题 / 关键词…',
      onSearch: function (kw) { state.kw = (kw || '').toLowerCase(); renderList(); }
    });
    $('btnGen').addEventListener('click', generate);
    $('genTopic').addEventListener('keydown', function (e) { if (e.key === 'Enter') generate(); });
    $('btnSend').addEventListener('click', sendChat);
    $('chatInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') sendChat(); });
    $('btnAdoptAll').addEventListener('click', adoptAll);
    $('advList').addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!t) return;
      var id = t.getAttribute('data-id'), act = t.getAttribute('data-act');
      if (act === 'adopt') decide(id, 'adopt');
      else if (act === 'reject') decide(id, 'reject');
      else if (act === 'view') S.navigate('alerts');
    });
    // 欢迎语
    addMsg('ai', '您好，我是 AI 安全研判助手。可以问我安规条文、违章处置与整改标准，我会检索知识库后作答。', 'RAG 已加载安全知识文档库');
    load();
  }

  function load() {
    return S.api('/api/ai/advice').then(function (list) {
      state.list = list || [];
      renderStats();
      renderList();
    }).catch(function (e) { S.toast(e.message || '研判建议加载失败', 'error'); });
  }

  function renderStats() {
    var list = state.list;
    var adopted = list.filter(function (a) { return a.adoptStatus === 'ADOPTED'; }).length;
    var pending = list.filter(function (a) { return a.adoptStatus === 'PENDING'; }).length;
    var decided = list.filter(function (a) { return a.adoptStatus === 'ADOPTED' || a.adoptStatus === 'REJECTED'; }).length;
    $('aTotal').innerHTML = list.length + '<small>条</small>';
    $('aAdopted').innerHTML = adopted + '<small>条</small>';
    $('aAdoptedSub').textContent = decided ? '采纳率 ' + (adopted * 100 / decided).toFixed(0) + '%' : '采纳率 —';
    $('aPending').innerHTML = pending + '<small>条</small>';
    $('btnAdoptAll').style.display = pending ? 'inline-flex' : 'none';
  }

  function renderList() {
    var box = $('advList');
    var list = state.list.filter(function (a) {
      if (!state.kw) return true;
      return ((a.title || '') + ' ' + (a.content || '') + ' ' + (a.reason || '')).toLowerCase().indexOf(state.kw) >= 0;
    });
    if (!list.length) {
      box.innerHTML = '<div style="color:#96A3B8;font-size:12px;text-align:center;padding:60px 0">' +
        (state.list.length ? '没有匹配「' + S.esc(state.kw) + '」的研判建议' : '暂无研判建议，点击右侧「生成研判」创建第一条') + '</div>';
      return;
    }
    box.innerHTML = list.map(function (a) {
      var ty = TYPE[a.adviceType] || { t: a.adviceType || '研判', c: 'gray' };
      var st = STATUS[a.adoptStatus] || { t: a.adoptStatus || '—', c: 'gray' };
      var ops = '';
      if (a.adoptStatus === 'PENDING') {
        ops = '<span class="link" data-act="adopt" data-id="' + a.id + '">采纳并下发</span><span class="link danger" data-act="reject" data-id="' + a.id + '">驳回</span>';
      } else {
        ops = '<span style="font-size:11px;color:#96A3B8">' + (a.adoptStatus === 'ADOPTED' ? '已作为决策依据下发班组' : '未采纳，仅留档') + '</span>';
      }
      return '<div class="adv' + (a.adoptStatus === 'PENDING' ? '' : ' done') + '">' +
        '<div class="hd"><span class="tag ' + ty.c + '">' + S.esc(ty.t) + '</span><b>' + S.esc(a.title || '') + '</b><span class="tm">' + S.fmtMDHM(a.createdAt) + '</span></div>' +
        '<div class="ct">' + S.esc(a.content || '') + '</div>' +
        '<div class="rs">研判依据：' + S.esc(a.reason || '—') + '</div>' +
        '<div class="ft"><span class="mdl">模型 ' + S.esc(a.model || 'DeepSeek + RAG') + '</span><span class="tag ' + st.c + '" style="height:20px">' + S.esc(st.t) + '</span>' +
        '<span class="ops">' + ops + '</span></div></div>';
    }).join('');
  }

  function generate() {
    if (state.busy) return;
    var type = $('genType').value, topic = $('genTopic').value.trim();
    state.busy = true;
    var btn = $('btnGen'); btn.classList.add('loading-dim');
    S.api('/api/ai/advice?adviceType=' + encodeURIComponent(type) + '&topic=' + encodeURIComponent(topic), { method: 'POST' })
      .then(function (a) {
        S.toast('已生成研判建议：' + ((a && a.title) || '') , 'ok');
        $('genTopic').value = '';
        return load();
      }).catch(function (e) { S.toast(e.message || '生成研判失败', 'error'); })
      .then(function () { state.busy = false; btn.classList.remove('loading-dim'); });
  }

  function decide(id, act) {
    var item = null;
    state.list.forEach(function (a) { if (String(a.id) === String(id)) item = a; });
    if (!item) return;
    var req = act === 'adopt'
      ? S.api('/api/ai/advice/' + id + '/adopt', { method: 'POST', body: { content: item.content } })
      : S.api('/api/ai/advice/' + id + '/reject', { method: 'POST' });
    req.then(function () {
      S.toast(act === 'adopt' ? '建议已采纳，已下发至责任班组' : '建议已驳回', 'ok');
      return load();
    }).catch(function (e) { S.toast(e.message || '操作失败', 'error'); });
  }

  function adoptAll() {
    var ids = state.list.filter(function (a) { return a.adoptStatus === 'PENDING'; }).map(function (a) { return a.id; });
    if (!ids.length) return;
    var chain = Promise.resolve();
    ids.forEach(function (id) {
      chain = chain.then(function () {
        var item = null;
        state.list.forEach(function (a) { if (a.id === id) item = a; });
        return S.api('/api/ai/advice/' + id + '/adopt', { method: 'POST', body: { content: item ? item.content : '' } });
      });
    });
    chain.then(function () { S.toast('已采纳 ' + ids.length + ' 条待决策建议', 'ok'); return load(); })
      .catch(function (e) { S.toast(e.message || '批量采纳失败', 'error'); });
  }

  /* ---------- AI 问答 ---------- */
  function addMsg(who, text, src) {
    var box = $('chatBox');
    var div = document.createElement('div');
    div.className = 'msg ' + who;
    div.textContent = text;
    if (src) { var s = document.createElement('span'); s.className = 'src'; s.textContent = src; div.appendChild(s); }
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
    return div;
  }

  function sendChat() {
    var input = $('chatInput');
    var q = input.value.trim();
    if (!q) { S.toast('请输入要咨询的安全问题', 'warn'); return; }
    input.value = '';
    addMsg('user', q);
    var tip = addMsg('ai', '正在检索知识库并生成回答…');
    tip.classList.add('typing');
    var btn = $('btnSend'); btn.classList.add('loading-dim');
    S.api('/api/ai/chat', { method: 'POST', body: { question: q } }).then(function (r) {
      tip.remove();
      addMsg('ai', (r && r.answer) || '暂无回答', ((r && r.model) || 'DeepSeek + RAG') + ' · ' + ((r && r.sources) || 'RAG 检索知识库'));
      // 问答会生成一条 QA 类型的研判记录，刷新列表与统计
      load();
    }).catch(function (e) {
      tip.remove();
      addMsg('ai', '回答失败：' + (e.message || '服务暂不可用，请稍后重试'));
    }).then(function () { btn.classList.remove('loading-dim'); });
  }

  boot();
})();
