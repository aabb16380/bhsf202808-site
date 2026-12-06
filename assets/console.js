/* ============================================================
   超管控制台（三站共用）
   ------------------------------------------------------------
   只有超级管理员看得见：⋯ 菜单里会多一项「控制台」。
   三个 tab：成员（加人 / 重置密码 / 停用 / 看登录状态）
             密钥（看状态 / 停用 / 解绑）
             排行（删单条 / 清空某个游戏）
   普通管理员和普通同学都看不到入口；就算手动调 RPC，服务端也会按 super 拒绝。
   ============================================================ */
(function () {
  'use strict';

  var B8 = window.B8;
  if (!B8) return;

  var panel = null;
  var tab = 'members';
  var members = [];
  var keys = [];
  var scores = [];
  var worship = [];
  var overallRows = [];
  var scoreError = '';
  var scoreGame = '';
  var deletions = [];
  var visits = [];
  var visitTimer = 0;
  var visitFilter = 'all';
  var visitQuery = '';
  var visitOpenKeys = {};
  var codeSaves = [];
  var judges = [];
  var bans = [];
  var banBusy = false;
  var feedback = [];
  var sudokuAcRows = [];
  var feedbackUnread = 0;
  var feedbackBadgeBusy = false;
  var feedbackBadgeAt = 0;
  var solPrompt = null;
  var solItems = [];
  var solTotal = 0;
  var solQuery = '';
  var solEditId = 0;
  var security = null;
  var securityAt = 0;
  var securityBusy = false;
  var securityErr = '';

  function notifyEvents(kind, memberNo) {
    try {
      if (typeof fetch !== 'function') return;
      var base = '';
      if (location.protocol === 'https:' && location.hostname === 'api.bhsf202808.fun') {
        base = '';
      } else {
        base = String((window.B8_CONFIG && (window.B8_CONFIG.engineApi || (window.B8_CONFIG.ai && window.B8_CONFIG.ai.api))) || '').replace(/\/+$/, '');
      }
      if (!base && location.hostname !== 'api.bhsf202808.fun') return;
      fetch(base + '/events/notify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-b8-token': tok()
        },
        body: JSON.stringify({ kind: kind, member_no: memberNo || '' })
      }).catch(function () {});
    } catch (e) {}
  }

  var GAMES = [
    { key: '', name: '全部' },
    { key: '__overall', name: '总榜' },
    { key: '2048', name: '2048' },
    { key: '2048time', name: '2048 · 计时' },
    { key: 'memory', name: '记忆翻牌' },
    { key: 'schulte', name: '舒尔特方格' },
    { key: 'piano', name: '钢琴辉' },
    { key: 'suika', name: '合成小辉辉' },
    { key: 'memnum', name: '记忆数字' },
    { key: 'reflex', name: '反应时间' },
    { key: 'clickspeed2', name: '手速测试' },
    { key: 'sudoku', name: '数独' },
    { key: 'mines:easy', name: '扫雷 · 初级' },
    { key: 'mines:medium', name: '扫雷 · 中级' },
    { key: 'mines:hard', name: '扫雷 · 高级' },
    { key: 'hb:sequence', name: '人类基准 · 序列记忆' },
    { key: 'hb:chimp', name: '人类基准 · 黑猩猩' },
    { key: 'hb:aim', name: '人类基准 · 瞄准' },
    { key: 'hb:typing', name: '人类基准 · 打字（旧公式）' },
    { key: 'hb:typing2', name: '人类基准 · 打字 v2' },
    { key: 'hb:verbal', name: '人类基准 · 词汇' },
    { key: 'hb:number', name: '人类基准 · 数字' },
    { key: 'hb:visual', name: '人类基准 · 视觉' },
    { key: 'ns:dots', name: '数感 · 点阵比对' },
    { key: 'ns:numberline', name: '数感 · 数轴估计' },
    { key: 'ns:quantity', name: '数感 · 总量估算' },
    { key: 'ns:angle', name: '数感 · 角度估算' },
    { key: 'ns:circle', name: '数感 · 手画圆' },
    { key: '__worship', name: '膜宙金' }
  ];

  function tok() { return B8.auth.token(); }
  function esc(s) { return B8.esc(s == null ? '' : s); }
  // v4.11.17：以前所有「函数不存在」都让人去跑 fix-v3.3.sql，安全页会显示错的补丁名。
  // 现在按报错里出现的函数名，指向真正需要跑的那份增量 SQL。
  var PATCH_OF = {
    b8_login_fail: 'fix-v4.11.15-login-risk.sql',
    b8_login_fail_list: 'fix-v4.11.15-login-risk.sql',
    b8_arcade_rank: 'fix-v4.11.23-rank-sum-drawguess.sql',
    b8_arcade_record_collapse: 'fix-v4.11.23-rank-sum-drawguess.sql',
    b8_arcade_games_list: 'fix-v4.11.23-rank-sum-drawguess.sql'
  };
  function errText(e) {
    var m = e && e.message ? String(e.message) : '网络异常';
    if (/function|schema cache|does not exist|Could not find|还没建好/i.test(m)) {
      for (var k in PATCH_OF) {
        if (PATCH_OF.hasOwnProperty(k) && m.indexOf(k) >= 0) {
          return '数据库还没更新：这个功能要先跑 supabase/' + PATCH_OF[k];
        }
      }
      return '数据库还没更新：请先跑 更新日志.md 最上面那条写的最新增量 SQL';
    }
    return esc(m);
  }

  /* ---------- 外壳 ---------- */
  function close() {
    if (visitTimer) clearInterval(visitTimer);
    visitTimer = 0;
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null;
  }

  function open() {
    close();
    infoLabel = currentMsgLabel();
    panel = document.createElement('div');
    panel.className = 'modal';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.innerHTML = '<div class="modal-inner console-inner" id="console-inner"></div>';
    document.body.appendChild(panel);
    B8.on(panel, 'click', function (e) { if (e.target === panel) close(); });
    B8.on(document, 'keydown', function esc2(e) {
      if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc2); }
    });
    render();
    pullInfoLabel();
    refreshFeedbackBadge(true);
  }

  function render() {
    var host = document.getElementById('console-inner');
    if (!host) return;

    var tabs = [
      { key: 'members', name: '成员' },
      { key: 'visits', name: '上线' },
      { key: 'bans', name: '封号' },
      { key: 'feedback', name: '意见箱' },
      { key: 'keys', name: '密钥' },
      { key: 'scores', name: '排行' },
      { key: 'notices', name: '通知' },
      { key: 'deletions', name: '最近删除' },
      { key: 'code', name: '代码' },
      { key: 'judges', name: '评测' },
      { key: 'solutions', name: '题解' },
      { key: 'security', name: '安全' }
    ];
    var isFunSite = document.body.getAttribute('data-site') === 'fun';
    if (!isFunSite) {
      tabs = tabs.filter(function (t) { return t.key !== 'feedback' && t.key !== 'solutions'; });
    }

    // 永久管理员没有提权会话（auth.state().elev 是 null），
    // 以前这里直接读 .exp 会抛错，整块面板就只剩一条空边框。
    var st0 = null;
    try { st0 = B8.auth.state ? B8.auth.state() : null; } catch (e) { st0 = null; }
    var elev = st0 && st0.elev;
    var sub = esc(B8.auth.nick()) + ' · ' + esc(B8.auth.elevLabel() || '超级管理员');
    if (elev && elev.exp) {
      sub += '　权限到 ' + new Date(elev.exp).toLocaleString('zh-CN', { hour12: false }) + ' 失效';
    } else {
      sub += '　永久管理员';
    }

    var html = '<div class="console-head">' +
      '<h3 class="modal-title">控制台</h3>' +
      '<div class="console-head-actions">' +
        '<span class="console-head-dot" id="console-feedback-dot" hidden></span>' +
        (isFunSite ? '<a class="btn ghost sm" href="ai.html?admin=1">AI 监管</a>' : '') +
        '<button class="btn ghost sm" type="button" id="console-close">关闭</button>' +
      '</div>' +
      '</div>' +
      '<p class="modal-note">' + sub + '</p>' +
      '<div id="console-risk-slot"></div>' +
      '<div class="chip-row console-tabs">';
    tabs.forEach(function (t) {
      html += '<button class="chip' + (tab === t.key ? ' on' : '') + '" type="button" data-tab="' +
        t.key + '" aria-pressed="' + (tab === t.key) + '">' + t.name + '</button>';
    });
    html += '</div><div id="console-body"><p class="form-note">读取中…</p></div>';
    host.innerHTML = html;
    paintFeedbackBadge();

    B8.on(document.getElementById('console-close'), 'click', close);
    B8.qsa('.console-tabs .chip', host).forEach(function (b) {
      B8.on(b, 'click', function () {
        tab = b.getAttribute('data-tab');
        render();
      });
    });

    if (tab === 'members') loadMembers();
    else if (tab === 'security') loadSecurity();
    else if (tab === 'bans') loadBans();
    else if (tab === 'feedback') loadFeedback();
    else if (tab === 'keys') loadKeys();
    else if (tab === 'notices') loadNotices();
    else if (tab === 'deletions') loadDeletions();
    else if (tab === 'code') loadCodeSaves();
    else if (tab === 'judges') loadJudges();
    else if (tab === 'solutions') loadSolutions();
    else if (tab === 'visits') loadVisits();
    else loadScores();

    // 每次打开 / 切 tab 都看一下有没有人反复输错密码（60 秒内用缓存，不重复打库）
    refreshRisk(false);
    scheduleVisits();
  }

  function scheduleVisits() {
    if (visitTimer) clearInterval(visitTimer);
    visitTimer = 0;
    if (tab !== 'visits' || !panel) return;
    visitTimer = setInterval(function () {
      if (tab === 'visits' && panel) loadVisits();
    }, 60 * 1000);
  }

  function body() { return document.getElementById('console-body'); }

  function fail(err) {
    var b = body();
    if (b) b.innerHTML = '<p class="form-status err">读取失败：' + errText(err) + '</p>';
  }

  /* ---------- 安全：谁在反复输错密码（只有超管看得到） ---------- */
  function secTime(v) {
    var d = new Date(v);
    if (isNaN(d.getTime())) return B8.date(v);
    return d.toLocaleString('zh-CN', {
      month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
    });
  }

  function secDevice(ua) {
    ua = String(ua || '');
    var plat = /iPhone|iPad|Android|Mobile/i.test(ua) ? '手机' : '电脑';
    var br = '其他浏览器';
    if (/MicroMessenger/i.test(ua)) br = '微信';
    else if (/Edg\//.test(ua)) br = 'Edge';
    else if (/Firefox\//.test(ua)) br = 'Firefox';
    else if (/Chrome\//.test(ua)) br = 'Chrome';
    else if (/Safari\//.test(ua)) br = 'Safari';
    return plat + ' · ' + br;
  }

  function paintRisk() {
    var slot = document.getElementById('console-risk-slot');
    if (!slot) return;
    var sm = (security && security.summary) || {};
    var n = Number(sm.fails24) || 0;
    if (!n) { slot.innerHTML = ''; return; }
    slot.innerHTML = '<button type="button" id="console-risk" style="display:block;width:100%;' +
      'text-align:left;margin:2px 0 10px;padding:9px 11px;border:1px solid var(--seal);' +
      'border-radius:8px;background:rgba(193,82,47,.08);color:var(--seal);font-size:12px;' +
      'line-height:1.6;cursor:pointer;font-family:var(--sans)">' +
      '⚠ 风险提示：近 24 小时有 <b>' + n + '</b> 次密码输错，涉及 <b>' +
      (Number(sm.nos24) || 0) + '</b> 个学号。点这里看是谁、要不要重置 →</button>';
    var btn = document.getElementById('console-risk');
    if (btn) B8.on(btn, 'click', function () { tab = 'security'; render(); });
  }

  function refreshRisk(force) {
    if (!panel) return;
    if (!force && security && Date.now() - securityAt < 60000) {
      paintRisk();
      if (tab === 'security') paintSecurity();
      return;
    }
    if (securityBusy) return;
    securityBusy = true;
    B8.sb.rpc('b8_login_fail_list', { p_token: tok(), p_limit: 40 }).then(function (res) {
      securityBusy = false;
      security = res || { summary: {}, rows: [] };
      securityAt = Date.now();
      securityErr = '';
      paintRisk();
      if (tab === 'security') paintSecurity();
    }, function (err) {
      securityBusy = false;
      securityErr = errText(err);
      if (tab === 'security') paintSecurity();
    });
  }

  function loadSecurity() {
    var b = body();
    if (b && !security) b.innerHTML = '<p class="form-note">读取中…</p>';
    if (security) paintSecurity();
    refreshRisk(false);
  }

  function paintSecurity() {
    var b = body();
    if (!b) return;
    if (securityErr && !security) {
      b.innerHTML = '<p class="form-status err">读取失败：' + securityErr + '</p>';
      return;
    }
    var sm = (security && security.summary) || {};
    var rows = (security && security.rows) || [];
    var n24 = Number(sm.fails24) || 0;

    var html = '<div class="console-block">' +
      '<h4 class="console-block-title">密码输错 · 风险提示</h4>' +
      '<p class="console-meta">近 24 小时 <b>' + n24 + '</b> 次，涉及 <b>' +
        (Number(sm.nos24) || 0) + '</b> 个学号；近 7 天 ' + (Number(sm.fails7) || 0) +
        ' 次，近 30 天 ' + (Number(sm.fails30) || 0) + ' 次。</p>' +
      '<p class="form-note" style="margin:6px 0 0">只有超管能看到这一页；记录里没有密码，' +
        '只有学号、时间和设备。某个学号反复输错，多半是忘了密码——在「成员」里生成临时密码，' +
        '私聊告诉他，别发在群里。</p>' +
      '<div class="chip-row" style="margin-top:8px">' +
        '<button class="btn ghost sm" type="button" id="sec-refresh">刷新</button>' +
      '</div></div>';

    if (!rows.length) {
      html += '<p class="form-note">最近 7 天没有输错的记录。</p>';
    } else {
      html += '<div class="console-list">';
      rows.forEach(function (r) {
        var name = r.name ? esc(r.name) : '（花名册里没有这个学号）';
        html += '<div class="console-row">' +
          '<div class="console-main">' +
            '<div class="console-title">' + name +
              ' <span class="console-dim">' + esc(r.no) + '</span></div>' +
            '<div class="console-meta">近 24 小时 <b>' + (Number(r.fails24) || 0) +
              '</b> 次 · 近 7 天 ' + (Number(r.fails7) || 0) + ' 次 · 最后一次 ' +
              esc(secTime(r.last_at)) + ' · ' + esc(secDevice(r.ua)) + '</div>' +
          '</div>' +
          '<div class="chip-row">' +
            '<button class="btn ghost sm" type="button" data-sec-reset="' + esc(r.no) +
              '" title="生成一个随机临时密码">临时密码</button>' +
          '</div></div>';
      });
      html += '</div>';
    }

    b.innerHTML = html;
    B8.on(document.getElementById('sec-refresh'), 'click', function () { refreshRisk(true); });
    B8.qsa('[data-sec-reset]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        var no = btn.getAttribute('data-sec-reset');
        B8.confirm('把 ' + no + ' 的密码重置成随机临时密码？\n原密码是哈希，取不回来，只能重置。\n' +
          '重置后请私聊把新密码发给本人。', {
          title: '重置成临时密码', okText: '重置', danger: true
        }).then(function (ok) {
          if (!ok) return;
          btn.disabled = true;
          B8.sb.rpc('b8_super_temp_pass', { p_token: tok(), p_no: no }).then(function (res) {
            B8.confirm('临时密码（' + res.student_no + '）：\n\n' + res.temp_pass +
              '\n\n私聊发给本人，让他登录后在右上角姓名 →「修改密码」里自己改。', {
              title: '临时密码', okText: '复制密码', cancelText: '关闭'
            }).then(function (copyIt) { if (copyIt) B8.copy(res.temp_pass); });
          }).catch(function (err) { btn.disabled = false; B8.toast(errText(err)); });
        });
      });
    });
  }

  /* ---------- 信息课：主页「消息」按钮改名 ---------- */
  var infoLabel = '消息';
  var infoSaving = false;
  var infoPendingLabel = null;   // 保存还没回来时又点了另一个名字，等它回来再按最后一次保存
  var infoEpoch = 0;   // 保存一次就 +1，旧的读取结果不能再把新名字覆盖回去

  // main.js 暴露的是 B8.msgLabel；旧代码这里找的是 window.B8MsgLabel，两边都要认。
  function msgLabelApi() {
    if (window.B8MsgLabel && window.B8MsgLabel.set) return window.B8MsgLabel;
    if (window.B8 && window.B8.msgLabel && window.B8.msgLabel.set) return window.B8.msgLabel;
    return null;
  }

  function currentMsgLabel() {
    var api = msgLabelApi() || (window.B8 && window.B8.msgLabel);
    if (api && api.current) {
      try { var v = api.current(); if (v) return String(v); } catch (e) {}
    }
    return '消息';
  }

  function applyMsgLabelNow(label) {
    var api = msgLabelApi();
    if (!api) return false;
    try { api.set(label); return true; } catch (e) { return false; }
  }

  function paintInfoNow() {
    var n = document.getElementById('console-info-now');
    if (n) n.textContent = '首页按钮：' + infoLabel;
  }

  // 控制台一打开就同步服务器上现在叫什么，标题栏不会先显示旧名字。
  function pullInfoLabel() {
    if (!B8.sb || !B8.sb.ready) return;
    var epoch = infoEpoch;
    B8.sb.rpc('b8_site_setting_get', { p_key: 'messages_label' }).then(function (res) {
      if (infoSaving || epoch !== infoEpoch) return;
      if (res && res.label) infoLabel = String(res.label);
      paintInfoNow();
    }).catch(function () {});
  }

  function infoPaint(note, bad) {
    var b = body();
    if (!b) return;
    b.innerHTML =
      '<div class="console-add" style="display:block">' +
        '<h3 class="console-h3" style="margin-top:0">主页「消息」按钮</h3>' +
        '<p class="console-meta">现在显示：<b>' + esc(infoLabel) + '</b></p>' +
        '<p class="form-note">点下面的按钮会同时改主页顶部入口、导航和页脚的「消息」字样。' +
        '设置存在服务器，所有同学刷新后都会看到。</p>' +
        '<div class="console-actions" style="flex-wrap:wrap">' +
          '<button class="btn primary sm" type="button" id="info-label-set">改成「信息课及消息」</button>' +
          '<button class="btn ghost sm" type="button" id="info-label-reset">恢复「消息」</button>' +
          '<a class="btn ghost sm" href="messages.html?tab=lesson">打开信息课</a>' +
        '</div>' +
        '<p class="form-status' + (bad ? ' err' : '') + '" id="info-status">' + esc(note || '') + '</p>' +
      '</div>';
    B8.on(document.getElementById('info-label-set'), 'click', function () {
      saveInfoLabel('信息课及消息');
    });
    B8.on(document.getElementById('info-label-reset'), 'click', function () {
      saveInfoLabel('消息');
    });
  }

  function infoStatus(msg, bad) {
    var n = document.getElementById('info-status');
    if (!n) return;
    n.textContent = msg || '';
    n.className = 'form-status' + (bad ? ' err' : ' ok');
  }

  function flushPendingInfoSave() {
    if (!infoPendingLabel) return;
    var next = infoPendingLabel;
    infoPendingLabel = null;
    saveInfoLabel(next);
  }

  function saveInfoLabel(label) {
    label = String(label == null ? '' : label).replace(/\s+/g, ' ').trim().slice(0, 12);
    if (!label) {
      infoStatus('名字不能为空（1–12 个字）', true);
      return;
    }
    infoLabel = label;
    infoEpoch++;
    // 先改本机：即使服务器慢 / 失败，超管当场就能看到首页按钮变化。
    applyMsgLabelNow(label);
    paintInfoNow();

    // 上一次保存还没回来：记下最后一次点击，回来后再串行保存，避免服务器写入乱序。
    if (infoSaving) {
      infoPendingLabel = label;
      if (tab === 'info') infoStatus('已在本机生效，等上一次保存完成后会保存这个名字…');
      return;
    }

    infoSaving = true;
    if (tab === 'info') infoStatus('已在本机生效，正在保存到服务器…');

    if (!B8.sb || !B8.sb.ready) {
      infoSaving = false;
      if (tab === 'info') infoPaint('已在本机生效；数据库未连接，其他设备不会同步。', true);
      B8.toast('已在本机生效；数据库未连接');
      return;
    }

    var tokens = [];
    [tok(), (B8.auth && B8.auth.memberToken ? B8.auth.memberToken() : '')].forEach(function (t) {
      if (t && tokens.indexOf(t) < 0) tokens.push(t);
    });
    function attempt(i, lastErr) {
      if (i >= tokens.length) return Promise.reject(lastErr || new Error('没有登录令牌'));
      return B8.sb.rpc('b8_site_setting_set', {
        p_token: tokens[i], p_key: 'messages_label', p_value: { label: label }
      }).catch(function (err) {
        var msg = (err && err.message) || '';
        if (i + 1 < tokens.length && /401|403|permission|not authorized|登录|权限/i.test(msg)) {
          return attempt(i + 1, err);
        }
        throw err;
      });
    }

    attempt(0).then(function () {
      infoSaving = false;
      infoLabel = label;
      paintInfoNow();
      if (tab === 'info') infoPaint('已保存到服务器：主页按钮现在叫「' + label + '」。');
      B8.toast('主页按钮已改成「' + label + '」');
      flushPendingInfoSave();
    }).catch(function (err) {
      infoSaving = false;
      var msg = (err && err.message) || '保存失败';
      // 服务器失败也保留本机效果，避免“点了没反应”。
      if (tab === 'info') {
        infoPaint('已在本机生效，但服务器没保存：' + msg +
          '。其他设备暂时看不到，可稍后重试。', true);
      }
      B8.toast('已在本机生效，服务器保存失败');
      flushPendingInfoSave();
    });
  }

  function loadInfo() {
    infoLabel = currentMsgLabel();
    paintInfoNow();
    infoPaint('读取中…');
    if (!B8.sb || !B8.sb.ready) { infoPaint('还没连上数据库；当前是本机缓存的名字。', true); return; }
    var epoch = infoEpoch;
    B8.sb.rpc('b8_site_setting_get', { p_key: 'messages_label' }).then(function (res) {
      if (infoSaving || epoch !== infoEpoch) return;
      if (res && res.label) infoLabel = String(res.label);
      paintInfoNow();
      infoPaint('');
    }).catch(function () {
      if (infoSaving || epoch !== infoEpoch) return;
      infoPaint('数据库还没更新（见 更新日志.md 最上面那条增量 SQL）；当前是本机缓存的名字。', true);
    });
  }

  /* ---------- 代码实验室：所有保存的代码 ---------- */
  function loadCodeSaves() {
    return B8.sb.rpc('b8_code_super_list', { p_token: tok(), p_limit: 100 }).then(function (res) {
      codeSaves = (res && res.items) || [];
      paintCodeSaves();
    }, fail);
  }

  function paintCodeSaves() {
    var b = body();
    if (!b) return;
    var html = '<p class="form-note">共 ' + codeSaves.length +
      ' 条代码快照；每次运行 / 调试 / 关闭源文件都会保存。点「查看完整代码」展开。</p>' +
      '<div class="console-list">';
    if (!codeSaves.length) {
      html += '<p class="form-note">还没有人运行过代码。</p>';
    }
    codeSaves.forEach(function (it) {
      var kind = it.kind === 'debug' ? '调试' : (it.kind === 'close' ? '关闭时' : '运行');
      var lang = it.lang === 'cpp' ? 'C++' : 'Python 3';
      html += '<div class="console-row">' +
        '<div class="console-main">' +
          '<div class="console-title">' + esc(it.title || '源文件') +
            ' <span class="console-dim">' + esc(it.member_name || '') + ' · ' + esc(it.member_no) + '</span></div>' +
          '<div class="console-meta">' + lang + ' · ' + kind + ' · ' + esc(B8.date(it.created_at)) +
            ' · ' + it.chars + ' 字符</div>' +
          '<div class="console-code-preview">' + esc(it.preview || '（空代码）') + '</div>' +
          '<button class="btn ghost sm" type="button" data-code-view="' + it.id + '">查看完整代码</button>' +
          '<pre class="console-code-full" id="console-code-' + it.id + '" hidden></pre>' +
        '</div>' +
      '</div>';
    });
    html += '</div>';
    b.innerHTML = html;

    B8.qsa('[data-code-view]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        var id = btn.getAttribute('data-code-view');
        var pre = document.getElementById('console-code-' + id);
        btn.disabled = true;
        B8.sb.rpc('b8_code_get', { p_token: tok(), p_id: Number(id) }).then(function (res) {
          var item = res && res.item;
          if (!item) throw new Error('读取失败');
          pre.textContent = item.code || '（空代码）';
          pre.hidden = false;
          btn.hidden = true;
        }).catch(function (err) {
          btn.disabled = false;
          B8.toast('读取失败：' + errText(err));
        });
      });
    });
  }

  /* ---------- 所有题目评测 ---------- */
  function loadJudges() {
    return B8.sb.rpc('b8_judge_super_list', { p_token: tok(), p_limit: 150 }).then(function (res) {
      judges = (res && res.items) || [];
      paintJudges();
    }, fail);
  }

  function paintJudges() {
    var b = body();
    if (!b) return;
    var label = function (st) {
      if (st === 'ac') return 'AC';
      if (st === 'partial') return 'Partial';
      if (st === 'error') return 'CE/RE';
      if (st === 'none') return '无测试点';
      return 'WA';
    };
    var html = '<p class="form-note">共 ' + judges.length +
      ' 次评测。点「进入评测页」可看代码和每个测试点。</p><div class="console-list">';
    if (!judges.length) html += '<p class="form-note">还没有人提交评测。</p>';
    judges.forEach(function (j) {
      html += '<div class="console-row">' +
        '<div class="console-main">' +
          '<div class="console-title">' + esc(j.problem_title) +
            ' <span class="console-dim">#' + j.problem_id + ' · ' + esc(j.member_name || j.member_no) + '</span></div>' +
          '<div class="console-meta">' +
            '<span class="judge-badge is-' + esc(j.status === 'partial' ? 'partial' : (j.status || 'wa')) + '">' +
              label(j.status) + ' ' + (j.passed || 0) + '/' + (j.total || 0) + '</span>' +
            ' · ' + esc(B8.dateTime ? B8.dateTime(j.created_at) : B8.date(j.created_at)) +
          '</div>' +
          '<div class="console-code-preview">' + esc(j.preview || '') + '</div>' +
          '<div class="chip-row" style="margin-top:7px">' +
            '<a class="btn ghost sm" href="score.html?id=' + j.id + '" target="_blank" rel="noopener">进入评测页</a>' +
          '</div>' +
        '</div>' +
      '</div>';
    });
    html += '</div>';
    b.innerHTML = html;
  }

  /* ---------- 成员 ---------- */
  function loadMembers() {
    return B8.sb.rpc('b8_super_members', { p_token: tok() }).then(function (rows) {
      members = rows || [];
      paintMembers();
    }, fail);
  }

  function loginState(m) {
    if (!m.active) return '<span class="tag warn">已停用</span>';
    if (!m.has_pass) return '<span class="tag plain">还没设密码</span>';
    if (!m.last_login) return '<span class="tag">已认领 · 从未登录</span>';
    var d = new Date(m.last_login);
    var t = isNaN(d.getTime()) ? B8.date(m.last_login) : d.toLocaleString('zh-CN', {
      month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
    });
    return '<span class="tag jade">在用 · ' + esc(t) + '</span>';
  }

  function paintMembers() {
    var b = body();
    if (!b) return;

    var never = members.filter(function (m) { return !m.last_login; }).length;

    var html = '<div class="console-add">' +
      '<div class="field"><label for="cm-no">学号</label>' +
      '<input class="input" id="cm-no" inputmode="numeric" maxlength="12" placeholder="20282351"></div>' +
      '<div class="field"><label for="cm-name">姓名</label>' +
      '<input class="input" id="cm-name" maxlength="16" placeholder="新同学"></div>' +
      '<button class="btn sm" type="button" id="cm-add">加进花名册</button>' +
      '</div>' +
      '<p class="form-note">共 ' + members.length + ' 人，其中 ' + never + ' 人还没登录过。</p>' +
      '<div class="console-list">';

    members.forEach(function (m) {
      html += '<div class="console-row">' +
        '<div class="console-main">' +
          '<div class="console-title">' + esc(m.name) + ' <span class="console-dim">' + esc(m.student_no) + '</span></div>' +
          '<div class="console-meta">' + loginState(m) +
            (m.claimed_at ? ' · 认领于 ' + esc(B8.date(m.claimed_at)) : '') +
          '</div>' +
        '</div>' +
        '<div class="chip-row">' +
          '<button class="btn ghost sm" type="button" data-reset="' + esc(m.student_no) + '" title="生成一个随机临时密码">临时密码</button>' +
          '<button class="btn ghost sm" type="button" data-clear-pass="' + esc(m.student_no) + '" title="清空密码，变成未注册状态">清空密码</button>' +
          '<button class="btn ghost sm" type="button" data-toggle="' + esc(m.student_no) + '" data-active="' + (m.active ? '1' : '0') + '">' +
            (m.active ? '停用' : '启用') + '</button>' +
        '</div>' +
      '</div>';
    });
    html += '</div>';
    b.innerHTML = html;

    B8.on(document.getElementById('cm-add'), 'click', function () {
      var no = (document.getElementById('cm-no').value || '').replace(/\s/g, '');
      var name = (document.getElementById('cm-name').value || '').trim();
      if (!/^\d{6,12}$/.test(no)) { B8.toast('学号是 6–12 位数字'); return; }
      if (name.length < 2) { B8.toast('姓名至少两个字'); return; }
      this.disabled = true;
      var btn = this;
      B8.sb.rpc('b8_super_member_add', { p_token: tok(), p_no: no, p_name: name })
        .then(function () {
          B8.toast('已加入：' + name);
          loadMembers();
        })
        .catch(function (err) { btn.disabled = false; B8.toast(errText(err)); });
    });

    B8.qsa('[data-reset]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        var no = btn.getAttribute('data-reset');
        // 原密码是 sha256，取不回来，只能重置成一个新的临时密码
        B8.confirm('把 ' + no + ' 的密码重置成随机临时密码？\n原密码是哈希，取不回来，只能重置。\n\n重置后临时密码会显示在列表最上面，复制转告本人。', {
          title: '重置成临时密码', okText: '重置', danger: true
        }).then(function (ok) {
          if (!ok) return;
          btn.disabled = true;
          B8.sb.rpc('b8_super_temp_pass', { p_token: tok(), p_no: no })
            .then(function (res) {
              var tempNo = res.student_no;
              var tempPwd = res.temp_pass;
              // 必须等列表重画完再插临时密码，否则会被 paintMembers 的 innerHTML 冲掉
              return loadMembers().then(function () {
                showTemp(tempNo, tempPwd);
                B8.toast('临时密码已生成，看列表最上面');
                // 再弹一次，避免列表刷新或切 tab 后找不到；点「复制密码」直接进剪贴板
                B8.confirm('临时密码（' + tempNo + '）：\n\n' + tempPwd +
                  '\n\n把它告诉本人。本人登录后可以在右上角姓名 →「修改密码」里自己改。', {
                  title: '临时密码', okText: '复制密码', cancelText: '关闭'
                }).then(function (copyIt) {
                  if (copyIt) B8.copy(tempPwd);
                });
              });
            })
            .catch(function (err) { btn.disabled = false; B8.toast(errText(err)); });
        });
      });
    });

    B8.qsa('[data-clear-pass]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        var no = btn.getAttribute('data-clear-pass');
        B8.confirm('把 ' + no + ' 的密码清空，变成「未注册」？\n\n' +
          '本人下次用学号登录时，会重新核对姓名并设置新密码；' +
          '当前所有登录会话也会被踢掉。', {
          title: '清空密码', okText: '清空', danger: true
        }).then(function (ok) {
          if (!ok) return;
          btn.disabled = true;
          B8.sb.rpc('b8_super_pass_clear', { p_token: tok(), p_no: no })
            .then(function () {
              B8.toast(no + ' 已变成未注册，等本人重新设置密码');
              loadMembers();
            })
            .catch(function (err) {
              btn.disabled = false;
              B8.toast(errText(err));
            });
        });
      });
    });

    B8.qsa('[data-toggle]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        var no = btn.getAttribute('data-toggle');
        var active = btn.getAttribute('data-active') === '1';
        var go = active
          ? B8.confirm('停用 ' + no + '？\n\n这个账号会立即被踢下线，不能再登录；\n已绑定的管理员密钥不会自动解绑。', {
              title: '停用账号', okText: '停用', danger: true
            })
          : Promise.resolve(true);
        go.then(function (ok) {
          if (!ok) return;
          btn.disabled = true;
          B8.sb.rpc('b8_super_member_toggle', { p_token: tok(), p_no: no, p_active: !active })
            .then(function () { B8.toast(active ? '已停用' : '已启用'); loadMembers(); })
            .catch(function (err) { btn.disabled = false; B8.toast(errText(err)); });
        });
      });
    });
  }


  /** 把新生成的密钥/密码显示在列表最上面，方便复制转告 */
  function showSecret(title, value) {
    var b = body();
    if (!b) return;
    var old = document.getElementById('console-temp');
    if (old && old.parentNode) old.parentNode.removeChild(old);

    var box = document.createElement('div');
    box.id = 'console-temp';
    box.className = 'console-temp';
    box.innerHTML = esc(title) + '：<code>' + esc(value) + '</code>';
    var cp = document.createElement('button');
    cp.type = 'button';
    cp.className = 'btn ghost sm';
    cp.textContent = '复制';
    B8.on(cp, 'click', function () { B8.copy(value); });
    box.appendChild(cp);
    b.insertBefore(box, b.firstChild);
  }
  /** 把重置出来的临时密码显示在列表最上面，方便复制转告 */
  function showTemp(no, pwd) {
    var b = body();
    if (!b) return;
    var old = document.getElementById('console-temp');
    if (old && old.parentNode) old.parentNode.removeChild(old);

    var box = document.createElement('div');
    box.id = 'console-temp';
    box.className = 'console-temp';
    box.innerHTML = '临时密码（' + esc(no) + '）：<code>' + esc(pwd) + '</code>';
    var cp = document.createElement('button');
    cp.type = 'button';
    cp.className = 'btn ghost sm';
    cp.textContent = '复制';
    B8.on(cp, 'click', function () { B8.copy(pwd); });
    box.appendChild(cp);
    b.insertBefore(box, b.firstChild);
  }
  /* ---------- 上线记录 ---------- */
  // IP 属地：服务器的 /ai/geo（离线 ip2region 库，访客 IP 不出服务器）。
  // 拿不到就只显示 IP，不影响列表。
  var GEO_API = (window.B8_CONFIG && (window.B8_CONFIG.engineApi ||
    (window.B8_CONFIG.ai && window.B8_CONFIG.ai.api))) || '';
  var geoCache = {};

  function primeGeo(list) {
    if (!GEO_API) return Promise.resolve();
    var want = [];
    (list || []).forEach(function (v) {
      var ip = String((v && v.ip) || '');
      if (ip && geoCache[ip] === undefined && want.indexOf(ip) < 0 && want.length < 300) want.push(ip);
    });
    if (!want.length) return Promise.resolve();

    var batches = [];
    for (var i = 0; i < want.length; i += 200) batches.push(want.slice(i, i + 200));

    return batches.reduce(function (chain, batch) {
      return chain.then(function () {
        return fetch(GEO_API + '/ai/geo?ips=' + encodeURIComponent(batch.join(',')), {
          headers: { 'x-b8-token': tok() },
          cache: 'no-store'
        }).then(function (r) {
          return r.ok ? r.json() : null;
        }).then(function (j) {
          var regions = (j && j.regions) || {};
          Object.keys(regions).forEach(function (ip) { geoCache[ip] = regions[ip] || ''; });
        }).catch(function () {});
      });
    }, Promise.resolve()).then(function () {}).catch(function () {});
  }

  function geoOf(ip) {
    return (ip && geoCache[ip]) ? geoCache[ip] : '';
  }

  /* ---------- 地域闸：一键只允许国内 / 只允许北京 ---------- */
  // 真正拦人的是 nginx（静态页也拦）；这里只写开关，root 的 timer 10 秒内落地。
  var gate = null;          // { mode, label, key } 或 { error:true }
  var gateBusy = false;

  function loadGate() {
    if (!GEO_API) return Promise.resolve();
    return fetch(GEO_API + '/ai/gate', {
      headers: { 'x-b8-token': tok() },
      cache: 'no-store'
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      gate = j || null;
    }).catch(function () {
      gate = { error: true };
    });
  }

  function setGate(mode, rotate) {
    if (gateBusy || !GEO_API) return;
    gateBusy = true;
    paintVisits();
    fetch(GEO_API + '/ai/gate', {
      method: 'POST',
      headers: { 'x-b8-token': tok(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: mode, rotate: !!rotate })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error((j && j.detail) || ('HTTP ' + r.status));
        gate = j;
      });
    }).catch(function (e) {
      gate = gate || {};
      gate.error = true;
      gate.errorText = (e && e.message) || '切换失败';
    }).then(function () {
      gateBusy = false;
      paintVisits();
    });
  }

  function gateCard() {
    if (!GEO_API) return '';
    if (!gate) return '<div class="console-card"><p class="form-note">正在读取地域闸状态…</p></div>';

    if (gate.error) {
      return '<div class="console-card">' +
        '<p class="form-note">地域闸状态读不到：' + esc(gate.errorText || '服务器没回话') +
        '（不影响上面的记录）</p></div>';
    }

    var modes = [
      { key: 'off', name: '谁都能进' },
      { key: 'cn', name: '只允许国内' },
      { key: 'bj', name: '只允许北京' }
    ];
    var btns = modes.map(function (m) {
      var on = gate.mode === m.key;
      return '<button class="chip' + (on ? ' on' : '') + '" type="button" data-gate-mode="' + m.key +
        '" aria-pressed="' + (on ? 'true' : 'false') + '"' + (gateBusy ? ' disabled' : '') + '>' +
        esc(m.name) + '</button>';
    }).join('');

    return '<div class="console-card">' +
      '<div class="console-title">地域闸 <span class="console-dim">当前：' + esc(gate.label || gate.mode) + '</span></div>' +
      '<div class="chip-row" style="margin-top:8px">' + btns +
        '<button class="btn ghost sm" type="button" data-gate-rotate="1"' + (gateBusy ? ' disabled' : '') +
        '>换通行码</button></div>' +
      '<p class="form-note" style="margin-top:8px">' +
        '开了以后，<b>整站（含行情接口和静态页）</b>只放行名单里的 IP：' +
        '「国内」= 中国 IP 段，「北京」= 北京 IP 段。切换后 <b>最多 10 秒</b>生效。' +
        '本机 127.0.0.1 永远放行（监控脚本用）。' +
      '</p>' +
      '<p class="form-note">通行码：<code>' + esc(gate.key || '—') + '</code>' +
        '（人在国外时打开 <code>' + 'https://bhsf202808.fun/b8gate?k=' + esc(gate.key || '') +
        '</code> 就会给自己发一个 30 天有效期的通行 cookie）</p>' +
      '</div>';
  }

  function loadVisits() {
    B8.sb.rpc('b8_super_visits', { p_token: tok(), p_limit: 10000 }).then(function (rows) {
      visits = rows || [];
      Promise.all([primeGeo(visits), loadGate()]).then(paintVisits, paintVisits);
    }, fail);
  }

  function visitDate(t) {
    var d = new Date(t);
    return isNaN(d.getTime()) ? null : d;
  }

  function visitClock(t) {
    var d = visitDate(t);
    if (!d) return '—';
    return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  function visitFull(t) {
    var d = visitDate(t);
    if (!d) return '—';
    return d.toLocaleString('zh-CN', {
      month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
    });
  }

  function paintVisits() {
    var b = body();
    if (!b) return;
    if (!visits.length) {
      b.innerHTML = gateCard() +
        '<p class="form-note">还没有上线记录。等大家打开一次站点就会有了。</p>';
      bindGate(b);
      return;
    }

    var now = Date.now();
    var mergedPack = mergeVisitGroups(visits, now);
    var items = mergedPack.items;
    var allGroups = mergedPack.groups;

    var qNorm = String(visitQuery || '').trim().toLowerCase();
    var groups = allGroups.filter(function (g) {
      if (visitFilter === 'member' && g.anon) return false;
      if (visitFilter === 'live' && !g.live) return false;
      if (!qNorm) return true;
      var hay = (g.name + ' ' + (g.member_no || '') + ' ' + (g.ip || '') + ' ' +
        (geoOf(g.ip) || '') + ' ' + (g.trail || '')).toLowerCase();
      return hay.indexOf(qNorm) >= 0;
    });

    var anonCount = items.filter(function (v) { return v.anon; }).length;
    var livePeople = {};
    var active24h = {};
    allGroups.forEach(function (g) {
      var pKey = g.anon ? ('ip:' + g.ip) : g.member_no;
      if (g.live) livePeople[pKey] = 1;
      if (!g.anon && (now - g.showEnd) <= 24 * 3600 * 1000) active24h[g.member_no] = 1;
    });
    var liveCount = Object.keys(livePeople).length;
    var active24Count = Object.keys(active24h).length;

    var html = gateCard() +
      '<div class="visit-stats-bar">' +
        '<span class="visit-stat-pill is-live">当前在线 <b>' + liveCount + '</b> 人</span>' +
        '<span class="visit-stat-pill">24h 活跃同学 <b>' + active24Count + '</b> 人</span>' +
        '<span class="visit-stat-pill">合并后 <b>' + allGroups.length + '</b> 次上线</span>' +
        '<span class="visit-stat-pill is-muted">原始 ' + items.length + ' 条（访客 ' + anonCount + '）</span>' +
      '</div>' +
      '<div class="visit-toolbar">' +
        '<div class="chip-row">' +
          '<button class="chip' + (visitFilter === 'all' ? ' on' : '') + '" type="button" data-vf="all">全部</button>' +
          '<button class="chip' + (visitFilter === 'member' ? ' on' : '') + '" type="button" data-vf="member">仅同学</button>' +
          '<button class="chip' + (visitFilter === 'live' ? ' on' : '') + '" type="button" data-vf="live">仅在线</button>' +
        '</div>' +
        '<input class="console-input visit-search" id="visit-search" type="search" maxlength="40" ' +
          'placeholder="搜姓名 / 学号 / IP / 页面…" value="' + esc(visitQuery) + '">' +
      '</div>' +
      '<p class="form-note">同一人（未登录按同 IP）在 <b>30 分钟内</b> 的多次打开与换页自动合并为一条上线记录；' +
      '在线时长按活跃区间并集去重计算（多标签页不重复叠加，中间关站空档不虚增）。点任意一条展开明细。</p>' +
      '<div class="console-list" id="visit-group-list">';

    if (!groups.length) {
      html += '<p class="form-note">没有符合筛选条件的上线记录。</p>';
    }

    groups.forEach(function (g, idx) {
      var sd = new Date(g.start);
      var ed = new Date(g.showEnd);
      var sameDay = sd.toDateString() === ed.toDateString();
      var range;
      if (g.live) {
        range = visitFull(g.start) + '–现在';
      } else if (g.showEnd - g.start < 60 * 1000 && g.segments.length === 1) {
        range = visitFull(g.start);
      } else if (sameDay) {
        range = visitFull(g.start) + '–' + visitClock(g.showEnd);
      } else {
        range = visitFull(g.start) + '–' + visitFull(g.showEnd);
      }

      var durBadge = '<span class="visit-mins' + (g.onlineMins >= 20 ? ' is-long' : '') + '">' +
        '上线 ' + g.onlineMins + ' 分钟</span>';
      var mergeBadge = g.mergeCount > 1
        ? ' <span class="console-dim">（合 ' + g.mergeCount + ' 次）</span>'
        : '';
      var status = g.live
        ? ' <span class="visit-live">在线</span>'
        : (g.hasPage ? ' <span class="console-dim">' + (g.allClosed ? '已关闭' : '已离开') + '</span>' : '');
      var trailText = g.trail ? ' · ' + esc(g.trail) : '';
      var isOpen = !!visitOpenKeys[g.groupKey];

      html += '<details class="visit-group" data-vg-idx="' + idx + '" data-vg-key="' + esc(g.groupKey) + '"' +
        (isOpen ? ' open' : '') + '>' +
        '<summary class="visit-summary">' +
          '<span class="visit-who">' + esc(g.name) +
            ' <span class="console-dim">' +
              esc(g.anon ? ('IP ' + (g.ip || '未知')) : g.member_no) +
              (geoOf(g.ip) ? ' · ' + esc(geoOf(g.ip)) : '') +
              trailText +
            '</span></span>' +
          '<span class="visit-when">' + esc(range) + ' · ' + durBadge + mergeBadge + status + '</span>' +
        '</summary>' +
        '<div class="visit-items">' + (isOpen ? renderVisitGroupItems(g) : '') + '</div></details>';
    });

    html += '</div>';
    b.innerHTML = html;

    B8.qsa('details.visit-group', b).forEach(function (det) {
      var idx = Number(det.getAttribute('data-vg-idx'));
      var gKey = det.getAttribute('data-vg-key') || '';
      var grp = groups[idx];
      det.addEventListener('toggle', function () {
        if (det.open) {
          if (gKey) visitOpenKeys[gKey] = 1;
          var box = det.querySelector('.visit-items');
          if (box && !box.innerHTML && grp) {
            box.innerHTML = renderVisitGroupItems(grp);
          }
        } else if (gKey) {
          delete visitOpenKeys[gKey];
        }
      });
    });

    B8.qsa('[data-vf]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        var vf = btn.getAttribute('data-vf') || 'all';
        if (visitFilter === vf) return;
        visitFilter = vf;
        paintVisits();
      });
    });
    var vSearch = document.getElementById('visit-search');
    if (vSearch) {
      B8.on(vSearch, 'input', function () {
        var pos = vSearch.selectionStart;
        visitQuery = vSearch.value || '';
        paintVisits();
        var next = document.getElementById('visit-search');
        if (next) {
          next.focus();
          try { if (pos != null) next.setSelectionRange(pos, pos); } catch (e) {}
        }
      });
    }
    bindGate(b);
  }

  function renderVisitGroupItems(g) {
    var out = '';
    g.segments.slice().reverse().forEach(function (seg) {
      if (seg.page) {
        var stayMin = Math.max(1, Math.round((seg.showEnd - seg.start) / 60000));
        var stLabel = seg.live ? '在线中' : (seg.closed ? '已关页' : '离开');
        out += '<div class="visit-item">' +
          '<span class="visit-time">' + esc(visitFull(seg.start)) + '</span>' +
          '<span class="visit-path">' +
            '<b class="visit-action is-page">页面</b> ' + esc(seg.detail || seg.path) +
            ' <span class="console-dim">· 停留约 ' + stayMin + ' 分钟（' + stLabel + '）</span>' +
          '</span>' +
        '</div>';
      } else {
        var v = seg.items[0];
        out += '<div class="visit-item">' +
          '<span class="visit-time">' + esc(visitFull(v.at)) + '</span>' +
          '<span class="visit-path">' +
            (v.action
              ? '<b class="visit-action">' + esc(v.action) + '</b> ' + esc(v.detail || '')
              : esc(v.detail || v.path)) +
          '</span>' +
        '</div>';
      }
    });
    return out;
  }

  function mergeVisitGroups(rawList, now) {
    var MERGE_GAP_MS = 30 * 60 * 1000;   // 半小时内同一人多次上线合并
    var BRIDGE_GAP_MS = 90 * 1000;       // 90 秒内心跳 / 切页视为连续在线
    now = Number(now) || Date.now();

    var items = (rawList || []).map(function (v) {
      var d = visitDate(v.opened_at);
      var last = visitDate(v.last_seen);
      var closed = visitDate(v.closed_at);
      var p = String(v.path || '首页');
      var m = /^\[([^\]]+)\]\s*(.*)$/.exec(p);
      var anon = !v.member_no;
      var atMs = d ? d.getTime() : 0;
      var lastMs = last ? last.getTime() : atMs;
      var closedMs = closed ? closed.getTime() : 0;
      return {
        member_no: v.member_no || '',
        name: anon ? '访客' : (v.name || v.member_no),
        ip: String(v.ip || ''),
        anon: anon,
        path: p,
        sid: String(v.sid || ''),
        action: m ? m[1] : '',
        detail: m ? m[2] : p,
        at: atMs,
        last: Math.max(atMs, lastMs, closedMs),
        closed: closedMs,
        raw: v.opened_at
      };
    }).filter(function (v) { return v.at > 0; }).sort(function (a, b) { return a.at - b.at; });

    // 1) 先把同一个页面会话 sid 折成一段 [start, end]
    var segments = [];
    var sids = {};
    items.forEach(function (v) {
      if (v.sid) {
        var sg = sids[v.sid];
        if (!sg) {
          sg = {
            sid: v.sid,
            page: true,
            member_no: v.member_no,
            name: v.name,
            ip: v.ip,
            anon: v.anon,
            path: v.path,
            detail: v.detail,
            start: v.at,
            end: Math.max(v.last, v.at),
            closed: v.closed,
            items: [v]
          };
          sids[v.sid] = sg;
          segments.push(sg);
        } else {
          sg.start = Math.min(sg.start, v.at);
          sg.end = Math.max(sg.end, v.last, v.at);
          if (v.closed) sg.closed = Math.max(sg.closed || 0, v.closed);
          if (!sg.ip && v.ip) sg.ip = v.ip;
          if (v.detail) sg.detail = v.detail;
          sg.items.push(v);
        }
      } else {
        segments.push({
          sid: '',
          page: false,
          member_no: v.member_no,
          name: v.name,
          ip: v.ip,
          anon: v.anon,
          path: v.path,
          detail: v.detail,
          action: v.action,
          start: v.at,
          end: Math.max(v.last, v.at),
          closed: v.closed,
          items: [v]
        });
      }
    });

    segments.forEach(function (sg) {
      sg.live = !!(sg.page && !sg.closed && (now - sg.end) < 90 * 1000);
      sg.showEnd = sg.live ? Math.max(now, sg.end) : sg.end;
    });
    segments.sort(function (a, b) { return a.start - b.start; });

    // 2) 按同一人（学号；未登录按 IP）在 30 分钟内滚动合并
    var groups = [];
    var lastByPerson = {};
    segments.forEach(function (sg) {
      var pKey = sg.anon ? ('ip:' + (sg.ip || 'unknown')) : ('no:' + sg.member_no);
      var g = lastByPerson[pKey];
      if (g && (sg.start - g.showEnd) <= MERGE_GAP_MS) {
        g.end = Math.max(g.end, sg.end);
        g.showEnd = Math.max(g.showEnd, sg.showEnd);
        g.live = g.live || sg.live;
        g.hasPage = g.hasPage || sg.page;
        if (sg.page && !sg.closed) g.allClosed = false;
        if (!g.ip && sg.ip) g.ip = sg.ip;
        if (sg.name && sg.name !== '访客') g.name = sg.name;
        g.segments.push(sg);
        Array.prototype.push.apply(g.items, sg.items);
      } else {
        g = {
          personKey: pKey,
          groupKey: pKey + '@' + sg.start,
          member_no: sg.member_no,
          name: sg.name,
          ip: sg.ip,
          anon: sg.anon,
          start: sg.start,
          end: sg.end,
          showEnd: sg.showEnd,
          live: sg.live,
          hasPage: sg.page,
          allClosed: sg.page ? !!sg.closed : false,
          segments: [sg],
          items: sg.items.slice()
        };
        groups.push(g);
        lastByPerson[pKey] = g;
      }
    });

    // 3) 计算合并后每条记录的真实在线分钟数（活跃区间并集）与浏览摘要
    groups.forEach(function (g) {
      var ivs = g.segments.map(function (sg) {
        // 单次动作或刚打开不足 30 秒的会话至少给 30 秒活跃窗（不越过 now），避免瞬时点击算成 0
        var s = sg.start;
        var minEnd = Math.min(now, s + (sg.page ? 45 * 1000 : 30 * 1000));
        var e = Math.max(sg.showEnd, minEnd, s);
        return [s, e];
      }).sort(function (a, b) { return a[0] - b[0]; });

      var totalMs = 0;
      if (ivs.length) {
        var curS = ivs[0][0];
        var curE = ivs[0][1];
        for (var i = 1; i < ivs.length; i++) {
          if (ivs[i][0] <= curE + BRIDGE_GAP_MS) {
            if (ivs[i][1] > curE) curE = ivs[i][1];
          } else {
            totalMs += Math.max(0, curE - curS);
            curS = ivs[i][0];
            curE = ivs[i][1];
          }
        }
        totalMs += Math.max(0, curE - curS);
      }
      g.onlineMs = totalMs;
      g.onlineMins = Math.max(1, Math.round(totalMs / 60000));
      g.mergeCount = g.segments.length;

      var seenPages = [];
      g.segments.forEach(function (sg) {
        var lbl = sg.page ? (sg.detail || sg.path) : (sg.action ? '[' + sg.action + ']' : (sg.detail || sg.path));
        if (lbl && seenPages.indexOf(lbl) < 0) seenPages.push(lbl);
      });
      if (seenPages.length <= 2) {
        g.trail = seenPages.join(' → ');
      } else {
        g.trail = seenPages[0] + ' → ' + seenPages[seenPages.length - 1] + ' 等 ' + seenPages.length + ' 项';
      }
    });

    groups.sort(function (a, b) {
      if (a.live !== b.live) return a.live ? -1 : 1;
      return b.showEnd - a.showEnd;
    });

    return { items: items, groups: groups };
  }

  function bindGate(b) {
    B8.qsa('[data-gate-mode]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        var mode = btn.getAttribute('data-gate-mode');
        if (!mode || (gate && gate.mode === mode)) return;
        if (mode !== 'off') {
          B8.confirm('开启「' + ({ cn: '只允许国内 IP', bj: '只允许北京 IP' }[mode] || mode) +
            '」？\n开起来以后，名单外的 IP 打开整站都会被拦（连 API 一起），最多 10 秒生效。\n' +
            '本机 127.0.0.1 永远放行；你在国外的话用下面的通行码。', {
              title: '开地域闸', okText: '开启', danger: true
            }).then(function (ok) {
            if (ok) setGate(mode, false);
          });
          return;
        }
        setGate(mode, false);
      });
    });

    var rot = B8.qsa('[data-gate-rotate]', b)[0];
    if (rot) {
      B8.on(rot, 'click', function () {
        B8.confirm('换一个通行码？旧的立刻失效，已经发出去的 cookie 也会失效。', {
          title: '换通行码', okText: '换掉'
        }).then(function (ok) {
          if (ok) setGate((gate && gate.mode) || 'off', true);
        });
      });
    }
  }
  /* ---------- 封号 ---------- */
  var BAN_SCOPES = [
    { key: 'public_chat', name: '禁止公屏发言' },
    { key: 'spectate_chat', name: '禁止观战 / 对局评论' },
    { key: 'rank', name: '禁止上榜' },
    { key: 'dm', name: '禁止私信' },
    { key: 'group_chat', name: '禁止群聊发言' },
    { key: 'room_chat', name: '禁止房间聊天' },
    { key: 'tieba', name: '禁止贴吧发帖和回帖' },
    { key: 'lesson', name: '禁止信息课发言' },
    { key: 'ai', name: '禁止使用 AI' },
    { key: 'play', name: '禁止开房 / 对局' },
    { key: 'chat', name: '禁止所有聊天' },
    { key: 'all', name: '全站封禁' }
  ];

  function banScopeName(k) {
    for (var i = 0; i < BAN_SCOPES.length; i++) if (BAN_SCOPES[i].key === k) return BAN_SCOPES[i].name;
    return k;
  }

  function loadBans() {
    var pMembers = members.length ? Promise.resolve(members) :
      B8.sb.rpc('b8_super_members', { p_token: tok() }).then(function (rows) {
        members = rows || [];
        return members;
      });
    Promise.all([
      pMembers,
      B8.sb.rpc('b8_bans_list', { p_token: tok() })
    ]).then(function (res) {
      bans = res[1] || [];
      renderBans();
    }).catch(function (err) {
      var b = body();
      if (b) {
        b.innerHTML = '<p class="form-status err">封号列表读不出来：' + errText(err) + '</p>';
      }
    });
  }

  function ban2(n) { return n < 10 ? '0' + n : '' + n; }

  function banStamp(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.getFullYear() + '-' + ban2(d.getMonth() + 1) + '-' + ban2(d.getDate()) +
      ' ' + ban2(d.getHours()) + ':' + ban2(d.getMinutes()) + ':' + ban2(d.getSeconds());
  }

  function banRemain(iso) {
    if (!iso) return '永久';
    var ms = new Date(iso).getTime() - Date.now();
    if (isNaN(ms)) return '';
    if (ms <= 0) return '已到期';
    var sec = Math.floor(ms / 1000);
    var day = Math.floor(sec / 86400); sec -= day * 86400;
    var hour = Math.floor(sec / 3600); sec -= hour * 3600;
    var min = Math.floor(sec / 60);
    if (day) return '剩 ' + day + ' 天 ' + hour + ' 小时';
    if (hour) return '剩 ' + hour + ' 小时 ' + min + ' 分';
    return '剩 ' + min + ' 分';
  }

  function banTimeLine(x) {
    var parts = [];
    if (x.expires_at) {
      parts.push('到 ' + banStamp(x.expires_at) + ' 结束');
      parts.push(banRemain(x.expires_at));
    } else {
      parts.push('永久');
    }
    if (x.created_at) parts.push('记录于 ' + banStamp(x.created_at));
    if (x.created_by) parts.push('操作人 ' + x.created_by);
    return parts.filter(function (v) { return !!v; }).join(' · ');
  }

  function renderBans() {
    var b = body();
    if (!b) return;
    var now = Date.now();
    var active = (bans || []).filter(function (x) {
      return x && (!x.expires_at || new Date(x.expires_at).getTime() > now);
    });
    var expired = (bans || []).filter(function (x) {
      return x && x.expires_at && new Date(x.expires_at).getTime() <= now;
    });
    var banMap = {};
    (bans || []).forEach(function (x) { if (x && x.member_no) banMap[x.member_no] = x; });

    var memberHtml = members.length ? members.map(function (m) {
      var existing = banMap[m.student_no];
      var isActive = !!(existing && (!existing.expires_at || new Date(existing.expires_at).getTime() > now));
      return '<label style="display:flex;align-items:center;gap:6px;min-width:0;font-size:13px;line-height:1.5;cursor:pointer">' +
        '<input type="checkbox" data-ban-member="' + esc(m.student_no) + '">' +
        '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' +
          esc((m.name || '') + '（' + m.student_no + '）') +
          (isActive ? ' <span class="console-dim">已封</span>' : '') +
        '</span></label>';
    }).join('') : '<span class="form-note">成员列表为空。</span>';

    var html = '<p class="form-note">可以一次选多个人，统一勾选项目、时长和原因，再点「封号」。封号立即生效，' +
      '被禁止的操作会在服务端被拒绝；每个人都会收到一条封号通知。</p>' +
      '<div class="console-row console-ban-form">' +
        '<div class="console-main">' +
          '<div class="console-field">' +
            '<span>选人（可多选） <span class="console-dim" id="ban-selected-count">已选 0 人</span></span>' +
            '<div style="max-height:240px;overflow:auto;border:1px solid var(--line);border-radius:8px;' +
              'background:var(--card);padding:9px 10px;display:grid;' +
              'grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:5px 14px">' +
              memberHtml +
            '</div>' +
            '<div class="chip-row" style="margin-top:6px">' +
              '<button class="btn ghost sm" type="button" id="ban-select-all">全选</button>' +
              '<button class="btn ghost sm" type="button" id="ban-select-none">清空选择</button>' +
            '</div>' +
          '</div>' +
          '<div class="console-ban-scopes">' +
            BAN_SCOPES.map(function (s) {
              return '<label><input type="checkbox" data-ban-scope="' + s.key + '"> ' + s.name + '</label>';
            }).join('') +
          '</div>' +
          '<div class="chip-row">' +
            '<label class="console-field">封多久' +
              '<select class="input" id="ban-days">' +
                '<option value="0">永久</option><option value="1">1 天</option>' +
                '<option value="3">3 天</option><option value="7">7 天</option>' +
                '<option value="30">30 天</option><option value="90">90 天</option>' +
                '<option value="custom">自定义</option>' +
              '</select></label>' +
            '<label class="console-field" id="ban-custom-wrap" hidden>自定义天数' +
              '<input class="input" id="ban-custom-days" type="number" min="1" max="3650" step="1" value="14">' +
            '</label>' +
            '<label class="console-field" style="flex:1 1 220px">原因（可选）' +
              '<input class="input" id="ban-reason" maxlength="200" placeholder="比如：多次刷屏">' +
            '</label>' +
          '</div>' +
          '<p class="form-note" id="ban-expiry-preview">永久，直到手动解除。</p>' +
          '<div class="chip-row" style="margin-top:8px">' +
            '<button class="btn sm" type="button" id="ban-save">封号</button>' +
            '<button class="btn ghost sm" type="button" id="ban-clear">解除选中的人</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    html += '<h3 class="console-h3">当前生效的封号 · ' + active.length + ' 人</h3><div class="console-list">';
    if (!active.length) {
      html += '<p class="form-note">现在没有生效的封号。</p>';
    }
    active.forEach(function (x) {
      html += '<div class="console-row">' +
        '<div class="console-main">' +
          '<div class="console-title">' + esc(x.member_name || x.member_no) +
            ' <span class="console-dim">' + esc(x.member_no) + '</span></div>' +
          '<div class="console-meta">禁止：' +
            (Array.isArray(x.scopes) ? x.scopes.map(banScopeName).join('、') : '—') + '</div>' +
          '<div class="console-meta">' + esc(banTimeLine(x)) +
            (x.reason ? ' · 原因：' + esc(x.reason) : '') +
          '</div>' +
        '</div>' +
        '<div class="chip-row"><button class="btn ghost sm" type="button" data-ban-remove="' +
          esc(x.member_no) + '">解除</button></div>' +
      '</div>';
    });
    html += '</div>';

    if (expired.length) {
      html += '<h3 class="console-h3">已过期 · ' + expired.length + '</h3><div class="console-list">';
      expired.slice(0, 30).forEach(function (x) {
        html += '<div class="console-row is-off"><div class="console-main">' +
          '<div class="console-title">' + esc(x.member_name || x.member_no) +
            ' <span class="console-dim">' + esc(x.member_no) + '</span></div>' +
          '<div class="console-meta">' +
            (x.created_at ? '记录于 ' + esc(banStamp(x.created_at)) + ' · ' : '') +
            '到期 ' + esc(banStamp(x.expires_at)) + ' · 已过期 · 禁止：' +
            (Array.isArray(x.scopes) ? x.scopes.map(banScopeName).join('、') : '—') + '</div>' +
        '</div></div>';
      });
      html += '</div>';
    }

    b.innerHTML = html;

    var memberBoxes = B8.qsa('[data-ban-member]', b);
    var countEl = document.getElementById('ban-selected-count');
    var autoFill = true;

    function selectedNos() {
      return memberBoxes.filter(function (cb) { return cb.checked; }).map(function (cb) {
        return cb.getAttribute('data-ban-member');
      });
    }

    function selectedBan(no) {
      for (var i = 0; i < (bans || []).length; i++) {
        if (bans[i] && bans[i].member_no === no) return bans[i];
      }
      return null;
    }

    function updateCount() {
      if (countEl) countEl.textContent = '已选 ' + selectedNos().length + ' 人';
    }

    function applySelection() {
      updateCount();
      if (!autoFill) return;
      var nos = selectedNos();
      var scopes = null;
      if (nos.length) {
        var first = selectedBan(nos[0]);
        if (first && Array.isArray(first.scopes)) scopes = first.scopes.slice();
        for (var i = 1; i < nos.length && scopes; i++) {
          var target = selectedBan(nos[i]);
          scopes = scopes.filter(function (s) {
            return !!(target && Array.isArray(target.scopes) && target.scopes.indexOf(s) >= 0);
          });
        }
      }
      B8.qsa('[data-ban-scope]', b).forEach(function (cb) {
        cb.checked = !!(scopes && scopes.indexOf(cb.getAttribute('data-ban-scope')) >= 0);
      });
      var reason = document.getElementById('ban-reason');
      if (reason) {
        var one = nos.length === 1 ? selectedBan(nos[0]) : null;
        reason.value = one && one.reason ? one.reason : '';
      }
    }

    memberBoxes.forEach(function (cb) { B8.on(cb, 'change', applySelection); });
    B8.qsa('[data-ban-scope]', b).forEach(function (cb) {
      B8.on(cb, 'change', function () { autoFill = false; });
    });

    var allBtn = document.getElementById('ban-select-all');
    if (allBtn) B8.on(allBtn, 'click', function () {
      memberBoxes.forEach(function (cb) { cb.checked = true; });
      applySelection();
    });

    var noneBtn = document.getElementById('ban-select-none');
    if (noneBtn) B8.on(noneBtn, 'click', function () {
      memberBoxes.forEach(function (cb) { cb.checked = false; });
      applySelection();
    });

    var daysSel = document.getElementById('ban-days');
    var customWrap = document.getElementById('ban-custom-wrap');
    var customInput = document.getElementById('ban-custom-days');
    var previewEl = document.getElementById('ban-expiry-preview');

    function selectedDays() {
      var raw = daysSel ? daysSel.value : '0';
      if (raw === 'custom') {
        var n = Number(customInput && customInput.value);
        if (!isFinite(n) || n < 1 || n > 3650 || Math.floor(n) !== n) return null;
        return Math.floor(n);
      }
      return Number(raw) || 0;
    }

    function updatePreview() {
      if (!previewEl) return;
      var days = selectedDays();
      if (days === null) {
        previewEl.className = 'form-status err';
        previewEl.textContent = '自定义天数要填 1–3650 的整数。';
        return;
      }
      previewEl.className = 'form-note';
      if (!days) {
        previewEl.textContent = '永久，直到手动解除。';
        return;
      }
      var until = new Date(Date.now() + days * 86400000);
      previewEl.textContent = '预计到 ' + banStamp(until.toISOString()) + ' 结束（' +
        banRemain(until.toISOString()) + '）';
    }

    function syncCustom() {
      if (customWrap) customWrap.hidden = !!(daysSel && daysSel.value !== 'custom');
      updatePreview();
    }

    if (daysSel) B8.on(daysSel, 'change', syncCustom);
    if (customInput) B8.on(customInput, 'input', updatePreview);
    syncCustom();

    var save = document.getElementById('ban-save');
    if (save) B8.on(save, 'click', function () {
      var nos = selectedNos();
      if (!nos.length) { B8.toast('先选至少一个同学'); return; }
      var scopes = B8.qsa('[data-ban-scope]:checked', b).map(function (cb) {
        return cb.getAttribute('data-ban-scope');
      });
      if (!scopes.length) { B8.toast('至少勾一个封号项目'); return; }
      var days = selectedDays();
      if (days === null) { B8.toast('自定义天数要填 1–3650 的整数'); return; }
      var reason = (document.getElementById('ban-reason') || {}).value || '';
      if (banBusy) return;
      banBusy = true;
      save.disabled = true;

      var jobs = nos.map(function (no) {
        return B8.sb.rpc('b8_ban_set', {
          p_token: tok(), p_no: no, p_scopes: scopes, p_days: days, p_reason: reason
        }).then(function () {
          return { ok: true, no: no };
        }, function (err) {
          return { ok: false, no: no, err: err };
        });
      });

      Promise.all(jobs).then(function (results) {
        banBusy = false;
        save.disabled = false;
        var good = results.filter(function (r) { return r.ok; });
        var bad = results.filter(function (r) { return !r.ok; });
        if (!bad.length) B8.toast('已封 ' + good.length + ' 人');
        else B8.toast('已封 ' + good.length + ' 人，' + bad.length + ' 人失败：' + errText(bad[0].err));
        if (good.length) notifyEvents('ban', good.length === 1 ? good[0].no : '');
        loadBans();
      });
    });

    var clear = document.getElementById('ban-clear');
    if (clear) B8.on(clear, 'click', function () {
      var nos = selectedNos();
      if (!nos.length) { B8.toast('先选至少一个同学'); return; }
      var who = nos.length === 1 ? '这个人' : ('这 ' + nos.length + ' 个人');
      B8.confirm('解除选中的' + who + '的全部封号？', { title: '解除封号', okText: '解除' })
        .then(function (ok) {
          if (!ok) return;
          var jobs = nos.map(function (no) {
            return B8.sb.rpc('b8_ban_remove', { p_token: tok(), p_no: no }).then(function () {
              return { ok: true, no: no };
            }, function (err) {
              return { ok: false, no: no, err: err };
            });
          });
          Promise.all(jobs).then(function (results) {
            var good = results.filter(function (r) { return r.ok; });
            var bad = results.filter(function (r) { return !r.ok; });
            if (!bad.length) B8.toast('已解除 ' + good.length + ' 人');
            else B8.toast('已解除 ' + good.length + ' 人，' + bad.length + ' 人失败：' + errText(bad[0].err));
            if (good.length) notifyEvents('ban', good.length === 1 ? good[0].no : '');
            loadBans();
          });
        });
    });

    B8.qsa('[data-ban-remove]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        var no = btn.getAttribute('data-ban-remove');
        B8.confirm('解除 ' + no + ' 的全部封号？', { title: '解除封号', okText: '解除' })
          .then(function (ok) {
            if (!ok) return;
            B8.sb.rpc('b8_ban_remove', { p_token: tok(), p_no: no }).then(function () {
              B8.toast('已解除');
              notifyEvents('ban', no);
              loadBans();
            }).catch(function (err) { B8.toast(errText(err)); });
          });
      });
    });
  }


  /* ---------- 意见箱 ---------- */
  function paintFeedbackBadge() {
    var head = document.getElementById('console-feedback-dot');
    if (head) {
      head.hidden = feedbackUnread <= 0;
      head.textContent = feedbackUnread > 99 ? '99+' : String(feedbackUnread);
      head.title = feedbackUnread > 0 ? feedbackUnread + ' 条未处理意见' : '';
    }
    var tabBtn = document.querySelector('.console-tabs [data-tab="feedback"]');
    if (!tabBtn) return;
    var dot = tabBtn.querySelector('.console-tab-dot');
    if (feedbackUnread <= 0) {
      if (dot && dot.parentNode) dot.parentNode.removeChild(dot);
      return;
    }
    if (!dot) {
      dot = document.createElement('span');
      dot.className = 'console-tab-dot';
      tabBtn.appendChild(dot);
    }
    dot.textContent = feedbackUnread > 99 ? '99+' : String(feedbackUnread);
  }

  function refreshFeedbackBadge(force) {
    if (document.body.getAttribute('data-site') !== 'fun') return;
    if (feedbackBadgeBusy) return;
    if (!force && Date.now() - feedbackBadgeAt < 30000) return;
    feedbackBadgeBusy = true;
    B8.sb.rpc('b8_feedback_list', { p_token: tok() }).then(function (rows) {
      feedbackBadgeBusy = false;
      feedbackBadgeAt = Date.now();
      feedback = Array.isArray(rows) ? rows : [];
      feedbackUnread = feedback.filter(function (x) { return !x.handled; }).length;
      paintFeedbackBadge();
    }).catch(function () {
      feedbackBadgeBusy = false;
    });
  }

  function loadFeedback() {
    Promise.all([
      B8.sb.rpc('b8_feedback_list', { p_token: tok() }),
      B8.sb.rpc('b8_sudoku_ac_list', { p_token: tok() }).catch(function () { return []; })
    ]).then(function (res) {
      var rows = res[0];
      sudokuAcRows = Array.isArray(res[1]) ? res[1] : [];
      feedback = Array.isArray(rows) ? rows : [];
      feedbackUnread = feedback.filter(function (x) { return !x.handled; }).length;
      feedbackBadgeAt = Date.now();
      paintFeedbackBadge();
      renderFeedback();
    }, fail);
  }

  function renderFeedback() {
    var b = body();
    if (!b) return;
    var unhandled = feedback.filter(function (x) { return !x.handled; }).length;
    var html = '<p class="form-note">普通成员在菜单「意见箱」提交的建议和图片；' +
      unhandled + ' 条未处理。</p><div class="console-list">';
    if (!feedback.length) {
      html += '<p class="form-note">还没有人提意见。</p>';
    }
    feedback.forEach(function (f) {
      html += '<div class="console-card' + (f.handled ? ' is-muted' : '') + '">' +
        '<div class="console-card-head"><b>' + esc(f.member_name || f.member_no || '匿名') + '</b>' +
        '<span class="console-tag' + (f.handled ? '' : ' is-warn') + '">' +
          (f.handled ? '已处理' : '未处理') + '</span>' +
        '<time>' + esc(f.created_at ? new Date(f.created_at).toLocaleString('zh-CN', { hour12: false }) : '') + '</time></div>' +
        '<p class="console-body">' + esc(f.body || '').replace(/\n/g, '<br>') + '</p>' +
        (f.image_url ? '<a class="console-img" href="' + esc(f.image_url) + '" target="_blank" rel="noopener">' +
          '<img src="' + esc(f.image_url) + '" alt="意见附图" loading="lazy"></a>' : '') +
        '<div class="console-actions">' +
          '<button class="btn ghost sm" type="button" data-fb-handle="' + f.id + '" data-fb-to="' + (f.handled ? '0' : '1') + '">' +
            (f.handled ? '标为未处理' : '标为已处理') + '</button>' +
          '<button class="btn ghost sm danger" type="button" data-fb-del="' + f.id + '">删除</button>' +
        '</div>' +
      '</div>';
    });
    html += '</div>';
    html += '<div class="console-block" style="margin-top:20px;border-top:1px dashed var(--line);padding-top:14px">' +
      '<div class="console-block-head"><h4 class="console-block-title">数独防作弊阈值</h4>' +
      '<span class="console-dim">默认 60（0 = 不拦截，100 = 最严）</span></div>' +
      '<div class="console-add" style="grid-template-columns:140px 110px auto">' +
        '<div class="field"><label for="sac-no">学号</label>' +
          '<input class="input" id="sac-no" inputmode="numeric" maxlength="12" placeholder="20282307"></div>' +
        '<div class="field"><label for="sac-val">阈值 (0–100)</label>' +
          '<input class="input" id="sac-val" type="number" min="0" max="100" value="60"></div>' +
        '<button class="btn sm" type="button" id="sac-save">保存阈值</button>' +
      '</div>';
    if (sudokuAcRows.length) {
      html += '<div class="console-list" style="margin-top:8px">';
      sudokuAcRows.forEach(function (r) {
        html += '<div class="console-row"><div class="console-main"><div class="console-title">' +
          esc(r.name || r.member_no) + ' <span class="console-dim">' + esc(r.member_no) + '</span></div></div>' +
          '<div class="chip-row"><span class="tag plain">阈值 ' + esc(r.threshold) + '</span></div></div>';
      });
      html += '</div>';
    }
    html += '</div>';
    b.innerHTML = html;

    var sacBtn = document.getElementById('sac-save');
    if (sacBtn) {
      B8.on(sacBtn, 'click', function () {
        var no = String((document.getElementById('sac-no') || {}).value || '').trim();
        if (B8.auth && B8.auth.normNo) no = B8.auth.normNo(no);
        var th = Math.max(0, Math.min(100, Math.round(Number((document.getElementById('sac-val') || {}).value) || 60)));
        if (!/^\d{6,12}$/.test(no)) { B8.toast('请填有效学号'); return; }
        sacBtn.disabled = true;
        B8.sb.rpc('b8_sudoku_ac_set', { p_token: tok(), p_no: no, p_threshold: th })
          .then(function () { B8.toast('已设置 ' + no + ' 数独阈值为 ' + th); loadFeedback(); })
          .catch(function (err) { sacBtn.disabled = false; B8.toast(errText(err)); });
      });
    }

    B8.qsa('[data-fb-handle]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        B8.sb.rpc('b8_feedback_handle', {
          p_token: tok(),
          p_id: Number(btn.getAttribute('data-fb-handle')),
          p_handled: btn.getAttribute('data-fb-to') === '1'
        }).then(function () { loadFeedback(); }).catch(function (err) { B8.toast(errText(err)); });
      });
    });
    B8.qsa('[data-fb-del]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        B8.confirm('删除这条意见？', { title: '删除意见', okText: '删除', danger: true })
          .then(function (ok) {
            if (!ok) return;
            B8.sb.rpc('b8_feedback_delete', {
              p_token: tok(), p_id: Number(btn.getAttribute('data-fb-del'))
            }).then(function () { loadFeedback(); }).catch(function (err) { B8.toast(errText(err)); });
          });
      });
    });
  }

  /* ---------- 密钥 ---------- */
  function loadKeys() {
    return B8.sb.rpc('b8_super_keys', { p_token: tok() }).then(function (rows) {
      keys = rows || [];
      paintKeys();
    }, fail);
  }

  function paintKeys() {
    var b = body();
    if (!b) return;

    var used = keys.filter(function (k) { return k.bound_no; }).length;

    var html = '<p class="form-note">共 ' + keys.length + ' 把，已绑出去 ' + used + ' 把。停用会立刻踢掉用这把密钥提权的会话。</p>' +
      '<div class="console-add">' +
        '<div class="field"><label for="ck-kind">类型</label>' +
          '<select class="input" id="ck-kind"><option value="admin">管理员</option><option value="super">超级管理员</option></select></div>' +
        '<div class="field"><label for="ck-label">备注</label>' +
          '<input class="input" id="ck-label" maxlength="40" placeholder="例如：新管理员 / 备用钥匙"></div>' +
        '<button class="btn sm" type="button" id="ck-add">新建密钥</button>' +
      '</div>' +
      '<div class="console-list">';

    keys.forEach(function (k) {
      html += '<div class="console-row' + (k.active ? '' : ' is-off') + '">' +
        '<div class="console-main">' +
          '<div class="console-title">' +
            '<span class="tag ' + (k.kind === 'super' ? '' : 'jade') + '">' +
              (k.kind === 'super' ? '超管' : '管理') + '</span> ' +
            esc(k.label) +
          '</div>' +
          '<div class="console-meta">' +
            (k.bound_no
              ? '绑给 ' + esc(k.bound_name || '') + '（' + esc(k.bound_no) + '）'
              : '<span class="console-dim">还没人用</span>') +
            (k.last_used ? ' · 最后使用 ' + esc(B8.date(k.last_used)) + ' · ' + (k.use_count || 0) + ' 次' : '') +
            (k.active ? '' : ' · <b>已停用</b>') +
          '</div>' +
        '</div>' +
        '<div class="chip-row">' +
          '<button class="btn ghost sm" type="button" data-key-toggle="' + k.id + '" data-active="' + (k.active ? '1' : '0') + '">' +
            (k.active ? '停用' : '启用') + '</button>' +
          (k.bound_no ? '<button class="btn ghost sm" type="button" data-unbind="' + k.id + '">解绑</button>' : '') +
          '<button class="btn ghost sm" type="button" data-reissue="' + k.id + '">重发</button>' +
        '</div>' +
      '</div>';
    });
    html += '</div>';
    b.innerHTML = html;

    B8.on(document.getElementById('ck-add'), 'click', function () {
      var kindEl = document.getElementById('ck-kind');
      var labelEl = document.getElementById('ck-label');
      var btn = document.getElementById('ck-add');
      btn.disabled = true;
      B8.sb.rpc('b8_super_key_new', {
        p_token: tok(),
        p_kind: kindEl ? kindEl.value : 'admin',
        p_label: labelEl ? labelEl.value.trim() : ''
      }).then(function (res) {
        return loadKeys().then(function () {
          showSecret('新密钥（' + (res.label || '') + '）', res.plain);
          B8.toast('密钥已创建，只显示这一次');
        });
      }).catch(function (err) {
        btn.disabled = false;
        B8.toast(errText(err));
      });
    });

    B8.qsa('[data-key-toggle]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        var id = Number(btn.getAttribute('data-key-toggle'));
        var active = btn.getAttribute('data-active') === '1';
        btn.disabled = true;
        B8.sb.rpc('b8_super_key_toggle', { p_token: tok(), p_id: id, p_active: !active })
          .then(function () { B8.toast(active ? '已停用，相关会话已踢掉' : '已启用'); loadKeys(); })
          .catch(function (err) { btn.disabled = false; B8.toast(errText(err)); });
      });
    });

    B8.qsa('[data-reissue]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        var id = Number(btn.getAttribute('data-reissue'));
        B8.confirm('重发之后旧密钥立刻作废（正在使用的密钥会失效），确定？', {
          title: '重发密钥', okText: '重发', danger: true
        }).then(function (ok) {
          if (!ok) return;
          btn.disabled = true;
          B8.sb.rpc('b8_super_key_reissue', { p_token: tok(), p_id: id })
            .then(function (res) {
              // 先重画列表，再把新密钥插到最上面，否则会被 paintKeys 的 innerHTML 冲掉。
              return loadKeys().then(function () {
                showSecret('新密钥（' + (res.label || '') + '）', res.plain);
              });
            })
            .catch(function (err) { btn.disabled = false; B8.toast(errText(err)); });
        });
      });
    });
    B8.qsa('[data-unbind]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        var id = Number(btn.getAttribute('data-unbind'));
        B8.confirm('解绑之后这把密钥可以给别人用，确定？', {
          title: '解绑密钥', okText: '解绑', danger: true
        }).then(function (ok) {
          if (!ok) return;
          btn.disabled = true;
          B8.sb.rpc('b8_super_key_unbind', { p_token: tok(), p_id: id })
            .then(function () { B8.toast('已解绑'); loadKeys(); })
            .catch(function (err) { btn.disabled = false; B8.toast(errText(err)); });
        });
      });
    });
  }

  /* ---------- 通知 ---------- */
  var notices = [];
  var noticeKind = 'once';
  var noticePinned = false;
  var noticeLevel = 'info';
  var noticeAudience = 'all';       // all | pick
  var noticeTargets = [];           // 指定同学的学号
  var noticeTargetQuery = '';       // 搜索框
  var noticeOpenId = 0;            // 当前展开详情的通知
  var NOTICE_MINS = [5, 15, 30, 60, 120, 240, 720, 1440];

  function noticeMinLabel(m) {
    if (m < 60) return m + ' 分钟';
    if (m === 1440) return '1 天';
    return (m / 60) + ' 小时';
  }

  function noticeMinOptions() {
    var html = '';
    NOTICE_MINS.forEach(function (m) {
      html += '<option value="' + m + '"' + (m === 60 ? ' selected' : '') + '>' +
        noticeMinLabel(m) + '</option>';
    });
    return html;
  }

  function loadNotices() {
    // 定向通知要在花名册里挑人；如果还没进过「成员」页，先把名单取回来（不重画成员页）。
    var ready = members.length ? Promise.resolve() :
      B8.sb.rpc('b8_super_members', { p_token: tok() }).then(function (rows) {
        members = rows || [];
      }, function () { /* 名单取不到也能发「所有人」 */ });
    return ready.then(function () {
      return B8.sb.rpc('b8_super_notices', { p_token: tok(), p_limit: 1000 });
    }).then(function (rows) {
      notices = rows || [];
      paintNotices();
    }, function (err) {
      var b = body();
      if (!b) return;
      var msg = err && err.message ? err.message : '网络异常';
      if (/Could not find the function|schema cache|does not exist/i.test(msg)) {
        msg = '「通知」要更新数据库：请在 Supabase SQL Editor 里跑一遍 supabase/install-all.sql（只需一次）。';
      }
      b.innerHTML = '<p class="form-status err">读取失败：' + esc(msg) + '</p>';
    });
  }

  function chipOn(btn, on) {
    if (!btn) return;
    btn.classList.toggle('on', !!on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  // 数据库还没重跑时，旧 b8_notice_publish 只有 7 个参数。
  // 「所有人」通知可以先退回旧签名发；定向通知必须等 SQL 更新。
  function publishNotice(args) {
    return B8.sb.rpc('b8_notice_publish', args).catch(function (err) {
      var msg = err && err.message ? err.message : '';
      if (noticeAudience === 'all' &&
          /PGRST202|Could not find the function|schema cache|does not exist/i.test(msg)) {
        var legacy = {};
        for (var k in args) if (k !== 'p_targets') legacy[k] = args[k];
        return B8.sb.rpc('b8_notice_publish', legacy);
      }
      throw err;
    });
  }

  function memberName(no) {
    for (var i = 0; i < members.length; i++) {
      if (members[i].student_no === no) return members[i].name || no;
    }
    return no;
  }

  // 只重画「选同学」这一段，不动标题/正文，输入时不会丢字。
  function renderNoticeTargets() {
    var box = document.getElementById('notice-target-list');
    if (!box) return;
    var cnt = document.getElementById('notice-target-count');
    if (cnt) cnt.textContent = '已选 ' + noticeTargets.length + ' 人';
    if (!members.length) {
      box.innerHTML = '<p class="notice-target-empty">花名册还没读出来；先发「所有人」，或去「成员」页刷新一下。</p>';
      return;
    }
    var q = String(noticeTargetQuery || '').trim().toLowerCase();
    var list = members.filter(function (m) {
      if (m.active === false) return false;
      if (!q) return true;
      return String(m.name || '').toLowerCase().indexOf(q) >= 0 ||
        String(m.student_no || '').indexOf(q) >= 0;
    });
    if (!list.length) {
      box.innerHTML = '<p class="notice-target-empty">没有匹配的同学。</p>';
      return;
    }
    var html = '';
    list.forEach(function (m) {
      var no = String(m.student_no || '');
      var on = noticeTargets.indexOf(no) >= 0;
      html += '<label><input type="checkbox" data-nt-no="' + esc(no) + '"' +
        (on ? ' checked' : '') + '> <span>' + esc(m.name || no) +
        '</span> <span class="console-dim">' + esc(no) + '</span></label>';
    });
    box.innerHTML = html;
  }

  function paintNoticeDetail(id) {
    var box = document.getElementById('notice-detail-' + id);
    if (!box) return;
    var n = null;
    for (var i = 0; i < notices.length; i++) if (Number(notices[i].id) === Number(id)) n = notices[i];
    if (!n) { box.hidden = true; return; }
    var targets = Array.isArray(n.targets) ? n.targets : [];
    box.hidden = false;
    box.innerHTML = '<p class="form-note">读取中…</p>';
    B8.sb.rpc('b8_notice_dismissers', { p_token: tok(), p_id: id }).then(function (rows) {
      var list = rows || [];
      var by = {};
      list.forEach(function (r) { by[r.member_no] = r; });
      var html = '<div class="notice-detail-head"><b>谁点掉了</b>' +
        '<span class="console-dim">已关 ' + list.length + ' 人' +
        (targets.length ? ' / 指定 ' + targets.length + ' 人' : '') + '</span></div>';
      if (targets.length) {
        html += '<p class="form-note">发给：' + targets.map(function (no) {
          return esc(memberName(no)) + '（' + esc(no) + '）';
        }).join('、') + '</p>';
        html += '<div class="notice-dismissers">';
        targets.forEach(function (no) {
          var r = by[no];
          html += '<div class="notice-dismisser' + (r ? '' : ' is-pending') + '">' +
            '<b>' + esc(memberName(no)) + '</b><span>' + esc(no) + '</span>' +
            '<time>' + (r ? '已点掉 · ' + esc(B8.dateTime(r.dismissed_at)) : '还没点掉') + '</time></div>';
        });
        html += '</div>';
      } else {
        html += '<p class="form-note">发给所有人。</p>';
        if (!list.length) {
          html += '<p class="notice-target-empty">还没有人点掉这条通知。</p>';
        } else {
          html += '<div class="notice-dismissers">';
          list.forEach(function (r) {
            html += '<div class="notice-dismisser"><b>' + esc(r.name || r.member_no) +
              '</b><span>' + esc(r.member_no) + '</span><time>' +
              esc(B8.dateTime(r.dismissed_at)) + '</time></div>';
          });
          html += '</div>';
        }
      }
      box.innerHTML = html;
    }, function (err) {
      var msg = err && err.message ? err.message : '网络异常';
      if (/Could not find the function|schema cache|does not exist/i.test(msg)) {
        msg = '要更新数据库（install-all.sql）后才能看谁点掉了。';
      }
      box.innerHTML = '<p class="form-status err">' + esc(msg) + '</p>';
    });
  }

  function paintNotices() {
    var b = body();
    if (!b) return;

    var html = '<p class="form-note">发布后大厅 45 秒内就能看到。' +
      '<b>单次通知</b>一直留着，谁点 × 谁就不再看到；' +
      '<b>时段通知</b>只在选定的时间内可见，过点自动消失（点 × 也是各人各关）。' +
      '勾了<b>置顶</b>显示在大厅最上面，普通通知显示在「正在对弈」上方。' +
      '关闭只在控制台可见记录，大厅里立刻消失。</p>';

    html += '<div class="console-add" style="grid-template-columns:1fr 1fr">' +
      '<div class="field"><label>类型</label><div class="chip-row">' +
        '<button class="chip' + (noticeKind === 'once' ? ' on' : '') + '" type="button" data-nk="once" aria-pressed="' +
          (noticeKind === 'once') + '">单次通知</button>' +
        '<button class="chip' + (noticeKind === 'period' ? ' on' : '') + '" type="button" data-nk="period" aria-pressed="' +
          (noticeKind === 'period') + '">时段通知</button>' +
      '</div></div>' +
      '<div class="field"><label>样式</label><div class="chip-row">' +
        '<button class="chip' + (noticePinned ? ' on' : '') + '" type="button" data-npin="1" aria-pressed="' +
          noticePinned + '">置顶</button>' +
        '<button class="chip' + (noticeLevel === 'warn' ? ' on' : '') + '" type="button" data-nlv="warn" aria-pressed="' +
          (noticeLevel === 'warn') + '">重要（红）</button>' +
      '</div></div>' +
      '<div class="field"><label>发给谁</label><div class="chip-row">' +
        '<button class="chip' + (noticeAudience === 'all' ? ' on' : '') + '" type="button" data-na="all" aria-pressed="' +
          (noticeAudience === 'all') + '">所有人</button>' +
        '<button class="chip' + (noticeAudience === 'pick' ? ' on' : '') + '" type="button" data-na="pick" aria-pressed="' +
          (noticeAudience === 'pick') + '">指定同学</button>' +
      '</div></div>' +
      '<div class="field" id="notice-min-field"' + (noticeKind === 'period' ? '' : ' hidden') + '>' +
        '<label for="notice-min">时段长度</label>' +
        '<select class="input" id="notice-min">' + noticeMinOptions() + '</select></div>' +
      '<div class="field"><label for="notice-title">标题</label>' +
        '<input class="input" id="notice-title" maxlength="80" placeholder="例：周五 16:00 棋类比赛"></div>' +
    '</div>' +
    '<div class="console-add" id="notice-target-wrap" style="grid-template-columns:1fr;margin-top:8px"' +
      (noticeAudience === 'pick' ? '' : ' hidden') + '>' +
      '<div class="field"><label>选同学 <span id="notice-target-count" class="console-dim">已选 0 人</span></label>' +
        '<input class="input" id="notice-target-search" maxlength="40" placeholder="搜名字或学号…" value="' +
          esc(noticeTargetQuery) + '">' +
        '<div class="notice-target-list" id="notice-target-list"></div>' +
      '</div>' +
    '</div>' +
    '<div class="console-add" style="grid-template-columns:1fr;margin-top:8px">' +
      '<div class="field"><label for="notice-body">正文（可空）</label>' +
        '<textarea class="input" id="notice-body" rows="3" maxlength="800" ' +
          'placeholder="时间、地点、要带什么"></textarea></div>' +
      '<button class="btn sm" type="button" id="notice-pub">发布通知</button>' +
    '</div>';

    var nowMs = Date.now();
    var liveNotices = [];
    var archivedNotices = [];
    notices.forEach(function (n) {
      var expMs = n.expires_at ? new Date(n.expires_at).getTime() : 0;
      var expired = !!(n.kind === 'period' && expMs && expMs <= nowMs);
      if (n.active && !expired) liveNotices.push(n);
      else archivedNotices.push(n);
    });

    function renderNoticeRow(n) {
      var bits = [];
      var expMs = n.expires_at ? new Date(n.expires_at).getTime() : 0;
      var expired = !!(n.kind === 'period' && expMs && expMs <= nowMs);
      bits.push((n.active && !expired)
        ? '<span class="tag jade">' + (n.kind === 'period' ? '时段' : '单次') + '</span>'
        : '<span class="tag plain">' + (expired ? '已过期' : '已关闭') + '</span>');
      if (n.pinned) bits.push('<span class="tag">置顶</span>');
      if (n.level === 'warn') bits.push('<span class="tag">重要</span>');
      var targets = Array.isArray(n.targets) ? n.targets : [];
      bits.push(targets.length
        ? '<span class="tag">指定 ' + targets.length + ' 人</span>'
        : '<span class="tag plain">所有人</span>');

      var bodyTxt = String(n.body || '');
      if (bodyTxt.length > 60) bodyTxt = bodyTxt.slice(0, 60) + '…';

      return '<div class="console-row' + ((n.active && !expired) ? '' : ' is-off') + '">' +
        '<div class="console-main">' +
          '<div class="console-title">' + bits.join(' ') + ' ' + esc(n.title) +
            ' <span class="console-dim">#' + esc(n.id) + '</span></div>' +
          '<div class="console-meta">' + (bodyTxt ? esc(bodyTxt) : '（没有正文）') + '</div>' +
          '<div class="console-meta">' +
            '发布 ' + esc(B8.dateTime(n.created_at)) +
            (n.created_name ? ' · ' + esc(n.created_name) : '') +
            (n.kind === 'period'
              ? (n.expires_at ? ' · 到 ' + esc(B8.dateTime(n.expires_at)) + ' 结束' : '')
              : ' · 一直有效') +
            ' · 已关 ' + (Number(n.dismissed_count) || 0) + ' 人' +
          '</div>' +
          '<div class="notice-detail-box" id="notice-detail-' + esc(n.id) + '"' +
            (noticeOpenId === Number(n.id) ? '' : ' hidden') + '></div>' +
        '</div>' +
        '<div class="chip-row">' +
          '<button class="btn ghost sm" type="button" data-ndetail="' + esc(n.id) + '">' +
            (noticeOpenId === Number(n.id) ? '收起' : '详情') + '</button>' +
          ((n.active && !expired)
            ? '<button class="btn ghost sm" type="button" data-nclose="' +
                esc(n.id) + '">关闭</button>'
            : '') +
        '</div>' +
      '</div>';
    }

    html += '<div class="console-list">';
    if (!notices.length) {
      html += '<p class="form-note">还没发过通知。</p>';
    } else if (!liveNotices.length) {
      html += '<p class="form-note">当前没有生效中的通知。</p>';
    }
    liveNotices.forEach(function (n) { html += renderNoticeRow(n); });
    html += '</div>';
    if (archivedNotices.length) {
      html += '<details class="console-archive"><summary class="console-archive-sum">已关闭 / 已失效的通知（' +
        archivedNotices.length + ' 条）</summary><div class="console-list">' +
        archivedNotices.map(renderNoticeRow).join('') +
        '</div></details>';
    }
    b.innerHTML = html;

    // 发给谁：所有人 / 指定同学
    B8.qsa('[data-na]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        noticeAudience = btn.getAttribute('data-na') === 'pick' ? 'pick' : 'all';
        B8.qsa('[data-na]', b).forEach(function (o) { chipOn(o, o === btn); });
        var wrap = document.getElementById('notice-target-wrap');
        if (wrap) wrap.hidden = noticeAudience !== 'pick';
        if (noticeAudience === 'pick') renderNoticeTargets();
      });
    });
    var nsearch = document.getElementById('notice-target-search');
    if (nsearch) {
      B8.on(nsearch, 'input', function () {
        noticeTargetQuery = nsearch.value || '';
        renderNoticeTargets();
      });
    }
    var nlist = document.getElementById('notice-target-list');
    if (nlist) {
      B8.on(nlist, 'change', function (e) {
        var no = e.target && e.target.getAttribute ? e.target.getAttribute('data-nt-no') : '';
        if (!no) return;
        var idx = noticeTargets.indexOf(no);
        if (e.target.checked) {
          if (idx < 0) noticeTargets.push(no);
        } else if (idx >= 0) {
          noticeTargets.splice(idx, 1);
        }
        var cnt = document.getElementById('notice-target-count');
        if (cnt) cnt.textContent = '已选 ' + noticeTargets.length + ' 人';
      });
    }
    renderNoticeTargets();

    // 详情：谁点掉了
    B8.qsa('[data-ndetail]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        var id = Number(btn.getAttribute('data-ndetail'));
        var box = document.getElementById('notice-detail-' + id);
        if (!box) return;
        if (noticeOpenId === id && !box.hidden) {
          noticeOpenId = 0;
          box.hidden = true;
          btn.textContent = '详情';
          return;
        }
        B8.qsa('[data-ndetail]', b).forEach(function (o) {
          var oid = Number(o.getAttribute('data-ndetail'));
          var ob = document.getElementById('notice-detail-' + oid);
          if (ob) ob.hidden = true;
          o.textContent = '详情';
        });
        noticeOpenId = id;
        box.hidden = false;
        btn.textContent = '收起';
        paintNoticeDetail(id);
      });
    });
    if (noticeOpenId) paintNoticeDetail(noticeOpenId);

    B8.qsa('[data-nk]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        noticeKind = btn.getAttribute('data-nk') === 'period' ? 'period' : 'once';
        B8.qsa('[data-nk]', b).forEach(function (o) { chipOn(o, o === btn); });
        var mf = document.getElementById('notice-min-field');
        if (mf) mf.hidden = noticeKind !== 'period';
      });
    });

    B8.qsa('[data-npin]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        noticePinned = !noticePinned;
        chipOn(btn, noticePinned);
      });
    });

    B8.qsa('[data-nlv]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        noticeLevel = noticeLevel === 'warn' ? 'info' : 'warn';
        chipOn(btn, noticeLevel === 'warn');
      });
    });

    var pub = document.getElementById('notice-pub');
    B8.on(pub, 'click', function () {
      var titleEl = document.getElementById('notice-title');
      var bodyEl = document.getElementById('notice-body');
      var minEl = document.getElementById('notice-min');
      var title = (titleEl && titleEl.value || '').trim();
      var text = (bodyEl && bodyEl.value || '').trim();
      var mins = Math.floor(Number(minEl && minEl.value) || 60);
      if (!title) { B8.toast('先写个标题'); if (titleEl) titleEl.focus(); return; }
      if (noticeAudience === 'pick' && !noticeTargets.length) {
        B8.toast('「指定同学」至少选一个；要发给所有人就切回「所有人」');
        return;
      }
      pub.disabled = true;
      publishNotice({
        p_token: tok(),
        p_kind: noticeKind,
        p_pinned: noticePinned,
        p_title: title,
        p_body: text,
        p_minutes: noticeKind === 'period' ? mins : 0,
        p_level: noticeLevel,
        p_targets: noticeAudience === 'pick' ? noticeTargets : []
      }).then(function (res) {
        var who = noticeAudience === 'pick' ? ('已发给 ' + noticeTargets.length + ' 人') : '已发布';
        B8.toast(res && res.expires_at
          ? who + '，到 ' + B8.dateTime(res.expires_at) + ' 自动消失'
          : who + '，一直留着直到有人点关闭');
        noticeAudience = 'all';
        noticeTargets = [];
        noticeTargetQuery = '';
        notifyEvents('notice');
        loadNotices();
      }).catch(function (err) {
        pub.disabled = false;
        var msg = err && err.message ? err.message : '网络异常';
        if (/Could not find the function|schema cache|does not exist/i.test(msg)) {
          msg = '要重跑 install-all.sql 才能发定向通知（数据库还没更新）';
        }
        B8.toast(msg);
      });
    });

    B8.qsa('[data-nclose]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        var id = Number(btn.getAttribute('data-nclose'));
        B8.confirm('关闭这条通知？大厅里立刻消失，记录还留在控制台里。', {
          title: '关闭通知', okText: '关闭', danger: true
        }).then(function (ok) {
          if (!ok) return;
          btn.disabled = true;
          B8.sb.rpc('b8_notice_close', { p_token: tok(), p_id: id })
            .then(function () { B8.toast('已关闭'); notifyEvents('notice'); loadNotices(); })
            .catch(function (err) { btn.disabled = false; B8.toast(errText(err)); });
        });
      });
    });
  }

  /* ---------- 最近删除 ---------- */
  function loadDeletions() {
    B8.sb.rpc('b8_super_photo_deletions', { p_token: tok(), p_limit: 500 })
      .then(function (rows) {
        deletions = rows || [];
        paintDeletions();
      }, function (err) {
        var b = body();
        if (!b) return;
        var msg = err && err.message ? err.message : '网络异常';
        if (/Could not find the function|schema cache|does not exist/i.test(msg)) {
          msg = '「最近删除」要更新数据库：请在 Supabase SQL Editor 里跑一遍 supabase/install-all.sql（只需一次）。';
        }
        b.innerHTML = '<p class="form-status err">读取失败：' + esc(msg) + '</p>';
      });
  }

  function kindName(k) {
    if (k === 'super') return '超管';
    if (k === 'admin') return '管理员';
    return '本人';
  }

  function msText(cs) {
    var v = Math.max(0, Math.round(Number(cs) || 0));
    var m = Math.floor(v / 6000), r = v % 6000;
    var s = Math.floor(r / 100), c = r % 100;
    return m + ':' + (s < 10 ? '0' + s : s) + '.' + (c < 10 ? '0' + c : c);
  }

  function scoreText(g, v) {
    var key = String(g || '');
    var n = Number(v) || 0;
    if (key === '2048time') {
      var tcs = 1000000 - n;
      return tcs > 0 ? msText(tcs) + ' 用时' : n + ' 分';
    }
    if (key === 'memory') return Math.max(0, 1000 - n) + ' 步';
    if (key === 'schulte') return ((60000 - n) / 1000).toFixed(2) + ' 秒';
    if (key === 'memnum') return (n / 10000).toFixed(2) + ' 分';
    if (key === 'hb:aim') return n + ' 分（越高越好）';
    if (key === 'hb:typing') return (n - 600000) + ' 分';
    if (key === 'hb:typing2') return (n / 100 - 9000).toFixed(2) + ' 分';
    if (key === 'reflex') return ((1000000 - n) / 1000).toFixed(0) + ' ms';
    if (key === 'ns:dots') return n + ' 轮';
    if (key.indexOf('ns:') === 0) return (n / 100).toFixed(2) + ' 分';
    if (key.indexOf('hb:') === 0) {
      var units = {
        'hb:sequence': '关', 'hb:visual': '关', 'hb:chimp': '个',
        'hb:verbal': '个', 'hb:number': '位'
      };
      return n + ' ' + (units[key] || '分');
    }
    return key.indexOf('mines:') === 0 ? msText(v) + ' 用时' : esc(v) + ' 分';
  }

  function gameLabel(g) {
    var map = { easy: '简单', normal: '普通', hard: '困难', expert: '极难' };
    var key = String(g);
    if (key.indexOf('sudoku:') === 0) return '数独 · ' + (map[key.slice(7)] || '');
    if (key.indexOf('mines:') === 0) return '扫雷 · ' + (map[key.slice(6)] || '');
    if (key.indexOf('piano:') === 0) return '钢琴辉';
    var names = {
      '2048': '2048', '2048time': '2048 · 计时', memory: '记忆翻牌', schulte: '舒尔特方格',
      suika: '合成小辉辉', memnum: '记忆数字', reflex: '反应时间',
      clickspeed2: '手速测试', clickspeed: '手速测试',
      'hb:sequence': '人类基准 · 序列记忆', 'hb:chimp': '人类基准 · 黑猩猩',
      'hb:aim': '人类基准 · 瞄准', 'hb:typing': '人类基准 · 打字（旧公式）',
      'hb:typing2': '人类基准 · 打字 v2',
      'hb:verbal': '人类基准 · 词汇', 'hb:number': '人类基准 · 数字',
      'hb:visual': '人类基准 · 视觉',
      'ns:dots': '数感 · 点阵比对', 'ns:numberline': '数感 · 数轴估计',
      'ns:quantity': '数感 · 总量估算', 'ns:angle': '数感 · 角度估算',
      'ns:circle': '数感 · 手画圆'
    };
    return names[key] || key;
  }

  function paintDeletions() {
    var b = body();
    if (!b) return;

    if (!deletions.length) {
      b.innerHTML = '<p class="form-note">还没有删除记录。</p>';
      return;
    }

    var html = '<p class="form-note">最近 ' + deletions.length +
      ' 条。</p>' +
      '<div class="console-list">';

    deletions.forEach(function (d) {
      var thumb = d.url
        ? '<img class="console-thumb" src="' + esc(d.url) + '" alt="" loading="lazy" decoding="async">'
        : '<span class="console-thumb is-empty" aria-hidden="true">无图</span>';
      var title = d.caption ? esc(d.caption) : '（没写说明）';
      var link = d.url
        ? ' · <a href="' + esc(d.url) + '" target="_blank" rel="noopener noreferrer">看原图 ↗</a>'
        : '';
      html += '<div class="console-row is-del">' +
        thumb +
        '<div class="console-main">' +
          '<div class="console-title">' + title +
            ' <span class="console-dim">#' + esc(d.photo_id) + ' · ' + esc(d.category || '合影') + '</span>' +
          '</div>' +
          '<div class="console-meta">' +
            '原上传：' + esc(d.uploader || d.uploader_no || '同学') +
            ' · 删除：<b>' + esc(d.deleted_by_name || d.deleted_by_no || '未知') + '</b>' +
            '（' + kindName(d.deleted_by_kind) + '）' +
            ' · ' + esc(B8.dateTime(d.deleted_at)) +
          '</div>' +
          '<div class="console-meta">' +
            '原上传时间 ' + esc(B8.dateTime(d.photo_created_at) || '—') +
            ' · 点赞 ' + esc(d.likes || 0) + link +
          '</div>' +
        '</div>' +
      '</div>';
    });
    html += '</div>';
    b.innerHTML = html;
  }

  /* ---------- 排行 ---------- */
  function loadScores() {
    if (scoreGame.indexOf('mines:') === 0) {
      B8.sb.rpc('b8_mines_top', {
        p_token: tok(), p_level: scoreGame.split(':')[1], p_limit: 100
      }).then(function (rows) {
        scoreError = '';
        scores = (rows || []).map(function (r) {
          return { id: 0, nick: r.nick, score: r.centis, created_at: r.at, member_no: '' };
        });
        paintScores();
      }).catch(function (err) { scoreError = errText(err); scores = []; paintScores(); });
      return;
    }
    if (scoreGame === '__overall') {
      B8.sb.rpc('b8_overall_rank', { p_token: tok(), p_limit: 100 }).then(function (res) {
        scoreError = '';
        overallRows = (res && res.rows) || [];
        paintScores();
      }).catch(function (err) {
        var msg = errText(err);
        if (/function|schema cache|does not exist|Could not find|函数还没建好/i.test(msg)) {
          msg = '总榜还没初始化：先跑 supabase/fix-v4.11.28-overall-tweaks.sql。';
        }
        scoreError = msg;
        overallRows = [];
        paintScores();
      });
      return;
    }
    if (scoreGame === '__worship') {
      B8.sb.rpc('b8_super_worship', { p_token: tok(), p_limit: 500 }).then(function (rows) {
        scoreError = '';
        worship = rows || [];
        paintScores();
      }).catch(function (err) {
        var msg = errText(err);
        if (/function|schema cache|does not exist|Could not find|函数还没建好/i.test(msg)) {
          msg = '膜宙金排行还没初始化：先跑一遍最新 install-all.sql（新增 b8_super_worship）。';
        }
        scoreError = msg;
        worship = [];
        paintScores();
      });
      return;
    }
    scoreError = '';
    B8.sb.rpc('b8_super_scores', { p_token: tok(), p_game: scoreGame || null, p_limit: 100 })
      .then(function (rows) {
        scores = rows || [];
        paintScores();
      }, fail);
  }

  function bindScoreTabs(b) {
    B8.qsa('[data-game]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        scoreGame = btn.getAttribute('data-game');
        loadScores();
      });
    });
  }

  function saveWorship(no, total, points, btn) {
    no = String(no == null ? '' : no).replace(/\s/g, '');
    if (B8.auth && B8.auth.normNo) no = B8.auth.normNo(no);
    var tStr = String(total == null ? '' : total).replace(/[,\s]/g, '').trim();
    var pStr = String(points == null ? '' : points).replace(/[,\s]/g, '').trim();
    if (tStr === '') tStr = '0';
    if (pStr === '') pStr = '0';
    if (!/^\d{6,12}$/.test(no)) { B8.toast('请填有效学号（8 位学号或班内 1–44）'); return; }
    if (!/^\d{1,60}$/.test(tStr) || !/^\d{1,60}$/.test(pStr)) {
      B8.toast('累计次数和剩余点数要是 0–60 位的非负整数');
      return;
    }
    tStr = tStr.replace(/^0+(?=\d)/, '');
    pStr = pStr.replace(/^0+(?=\d)/, '');
    if (btn) btn.disabled = true;
    B8.sb.rpc('b8_super_worship_set', {
      p_token: tok(), p_no: no, p_total: tStr, p_points: pStr
    }).then(function () {
      B8.toast('已保存 ' + no + '：' + tStr + ' 次 / ' + pStr + ' 点');
      loadScores();
    }).catch(function (err) {
      if (btn) btn.disabled = false;
      B8.toast(errText(err));
    });
  }

  function paintScores() {
    var b = body();
    if (!b) return;

    var html = '<div class="chip-row console-tabs">';
    GAMES.forEach(function (g) {
      html += '<button class="chip' + (scoreGame === g.key ? ' on' : '') + '" type="button" data-game="' +
        g.key + '" aria-pressed="' + (scoreGame === g.key) + '">' + g.name + '</button>';
    });
    html += '</div>';

    if (scoreGame === '__overall') {
      html += '<p class="form-note">总榜把 26 个单项榜经极值放大合成 0–100（Σ = 50 + 6.25×S，S = 前 8 正分 S⁺ + 后 8 负分 S⁻）；' +
        '这里只读，改分请去对应单项榜。</p>';
      html += '<div class="console-list">';
      if (!overallRows.length) {
        html += '<p class="form-note">总榜还没有数据。</p>';
      }
      overallRows.forEach(function (r) {
        var detail = Array.isArray(r.detail) ? r.detail : [];
        var items = detail.map(function (d) {
          var q = Number(d.q) || 0;
          return d.label + ' ' + (q >= 0 ? '+' : '') + q.toFixed(2);
        }).join(' · ');
        var sTxt = (Number(r.s) || 0) >= 0 ? ('+' + (Number(r.s) || 0).toFixed(2)) : (Number(r.s) || 0).toFixed(2);
        var hlTxt = (r.s_high != null && r.s_low != null)
          ? '（高+' + Number(r.s_high).toFixed(2) + '/低' + Number(r.s_low).toFixed(2) + '）'
          : '';
        html += '<div class="console-row">' +
          '<div class="console-main">' +
            '<div class="console-title">' + esc(r.rank) + '. ' + esc(r.name || '同学') +
              ' <span class="console-dim">Σ ' + (Number(r.sigma) || 0).toFixed(2) +
              ' · ' + (Number(r.projects) || 0) + ' 项 · S ' + esc(sTxt + hlTxt) +
              (r.member_no ? ' · ' + esc(r.member_no) : '') + '</span></div>' +
            '<div class="console-meta">' + esc(items || '—') + '</div>' +
          '</div>' +
          '<div class="chip-row"><span class="console-dim">只读</span></div>' +
        '</div>';
      });
      html += '</div>';
      if (scoreError) {
        html += '<p class="form-status err">' + esc(scoreError) + '</p>';
      }
      b.innerHTML = html;
      bindScoreTabs(b);
      return;
    }

    if (scoreGame === '__worship') {
      html += '<p class="form-note">膜宙金按每个人当前点数排序（支持最高 60 位大整数精确读写）；可以直接改累计次数和剩余点数，' +
        '没有记录的人也能在下面新建。</p>';
      html += '<div class="console-add" style="grid-template-columns:132px 132px 132px auto">' +
        '<div class="field"><label for="w-no">学号</label>' +
          '<input class="input" id="w-no" inputmode="numeric" maxlength="12" placeholder="20282307"></div>' +
        '<div class="field"><label for="w-total">累计次数</label>' +
          '<input class="input" id="w-total" type="text" inputmode="numeric" maxlength="60" placeholder="0"></div>' +
        '<div class="field"><label for="w-points">剩余点数</label>' +
          '<input class="input" id="w-points" type="text" inputmode="numeric" maxlength="60" placeholder="0"></div>' +
        '<button class="btn sm" type="button" id="w-add">保存 / 新建</button>' +
        '</div>';
      html += '<div class="console-list">';
      if (!worship.length) {
        html += '<p class="form-note">还没有人膜过；用上面的学号新建一条。</p>';
      }
      worship.forEach(function (w, i) {
        html += '<div class="console-row">' +
          '<div class="console-main">' +
            '<div class="console-title">' + (i + 1) + '. ' + esc(w.nick || '同学') +
              ' <span class="console-dim">' + esc(w.member_no || '') + '</span></div>' +
            '<div class="console-meta">' +
              (w.updated_at ? esc(B8.dateTime(w.updated_at)) : '') +
            '</div>' +
          '</div>' +
          '<div class="chip-row">' +
            '<input class="input" type="text" inputmode="numeric" maxlength="60" style="width:108px" ' +
              'value="' + esc(w.total) + '" data-w-total="' + esc(w.member_no) + '" ' +
              'title="累计膜拜次数" aria-label="累计膜拜次数">' +
            '<input class="input" type="text" inputmode="numeric" maxlength="60" style="width:108px" ' +
              'value="' + esc(w.points || 0) + '" data-w-points="' + esc(w.member_no) + '" ' +
              'title="剩余点数" aria-label="剩余点数">' +
            '<button class="btn ghost sm" type="button" data-w-save="' + esc(w.member_no) + '">保存</button>' +
          '</div>' +
        '</div>';
      });
      html += '</div>';
      if (scoreError) {
        html += '<p class="form-status err">' + esc(scoreError) + '</p>';
      }
      b.innerHTML = html;
      bindScoreTabs(b);

      var addBtn = document.getElementById('w-add');
      B8.on(addBtn, 'click', function () {
        saveWorship(
          (document.getElementById('w-no') || {}).value,
          (document.getElementById('w-total') || {}).value,
          (document.getElementById('w-points') || {}).value,
          addBtn
        );
      });
      B8.qsa('[data-w-save]', b).forEach(function (btn) {
        B8.on(btn, 'click', function () {
          var no = btn.getAttribute('data-w-save');
          var t = b.querySelector('[data-w-total="' + no + '"]');
          var p = b.querySelector('[data-w-points="' + no + '"]');
          saveWorship(no, t ? t.value : 0, p ? p.value : 0, btn);
        });
      });
      return;
    }

    html += '<div class="console-list">';
    if (!scores.length) {
      html += '<p class="form-note">这个范围里还没有成绩。</p>';
    }
    scores.forEach(function (s, i) {
      html += '<div class="console-row">' +
        '<div class="console-main">' +
          '<div class="console-title">' + (i + 1) + '. ' + esc(s.nick || '匿名') +
            ' <span class="console-dim">' + scoreText(scoreGame, s.score) + ' · ' + esc(gameLabel(s.game)) + '</span></div>' +
          '<div class="console-meta">' + esc(B8.dateTime(s.created_at)) +
            (s.member_no ? ' · ' + esc(s.member_no) : '') + '</div>' +
        '</div>' +
        '<div class="chip-row">' +
          '<input class="input" type="number" inputmode="numeric" min="0" max="10000000" step="1" ' +
            'style="width:110px" value="' + esc(s.score) + '" data-score-input="' + s.id + '" ' +
            'aria-label="修改 ' + esc(s.nick || '匿名') + ' 的分数">' +
          '<button class="btn ghost sm" type="button" data-score-save="' + s.id + '">保存分数</button>' +
          '<button class="btn ghost sm" type="button" data-score-del="' + s.id + '">删除</button>' +
        '</div>' +
      '</div>';
    });
    html += '</div>';

    html += '<div class="console-foot">' +
      '<span class="form-note">清空只删这一个游戏的成绩，删了就回不来了。</span>' +
      '<button class="btn ghost sm" type="button" id="score-clear">清空' +
        (scoreGame ? '「' + (GAMES.filter(function (g) { return g.key === scoreGame; })[0] || {}).name + '」' : '全部') +
      '</button></div>';
    b.innerHTML = html;

    bindScoreTabs(b);

    B8.qsa('[data-score-save]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        var id = Number(btn.getAttribute('data-score-save'));
        var input = b.querySelector('[data-score-input="' + id + '"]');
        var v = Math.floor(Number(input ? input.value : NaN));
        if (!isFinite(v) || v < 0 || v > 10000000) {
          B8.toast('分数要是 0–10000000 的整数');
          if (input) input.focus();
          return;
        }
        btn.disabled = true;
        B8.sb.rpc('b8_super_score_set', { p_token: tok(), p_id: id, p_score: v })
          .then(function () { B8.toast('已改成分数 ' + v); loadScores(); })
          .catch(function (err) { btn.disabled = false; B8.toast(errText(err)); });
      });
    });

    B8.qsa('[data-score-del]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        btn.disabled = true;
        B8.sb.rpc('b8_super_score_delete', { p_token: tok(), p_id: Number(btn.getAttribute('data-score-del')) })
          .then(function () { B8.toast('已删除'); loadScores(); })
          .catch(function (err) { btn.disabled = false; B8.toast(errText(err)); });
      });
    });

    var clearBtn = document.getElementById('score-clear');
    if (clearBtn) {
      B8.on(clearBtn, 'click', function () {
        B8.confirm('确定清空？删了就回不来了。', {
          title: '清空排行', okText: '清空', danger: true
        }).then(function (ok) {
          if (!ok) return;
          clearBtn.disabled = true;
          B8.sb.rpc('b8_super_score_clear', { p_token: tok(), p_game: scoreGame || null })
            .then(function (n) { B8.toast('清掉了 ' + (Number(n) || 0) + ' 条'); loadScores(); })
            .catch(function (err) { clearBtn.disabled = false; B8.toast(errText(err)); });
        });
      });
    }
  }

  /* ---------- 题解管理（v4.11.14 / v4.11.32） ---------- */
  function loadSolutions() {
    Promise.all([
      B8.sb.rpc('b8_lesson_ai_prompt', {}),
      B8.sb.rpc('b8_lesson_ai_solution_list', { p_token: tok(), p_q: solQuery || null, p_limit: 200 })
    ]).then(function (res) {
      solPrompt = res[0] || {};
      var lst = res[1] || {};
      solItems = Array.isArray(lst.items) ? lst.items : [];
      solTotal = Number(lst.total) || solItems.length;
      paintSolutions();
    }, fail);
  }

  function paintSolutions() {
    var b = body();
    if (!b) return;
    var pr = solPrompt || {};
    var curText = pr.custom ? (pr.text || '') : (pr.default || '');

    var html = '<div class="console-block">' +
      '<div class="console-block-head">' +
        '<h4 class="console-block-title">八班AI 题解系统提示词</h4>' +
        '<span class="console-dim">' + (pr.custom ? '当前使用自定义提示词' : '当前使用默认提示词') + '</span>' +
      '</div>' +
      '<textarea class="console-textarea" id="sol-prompt-text" rows="5" maxlength="6000">' + esc(curText) + '</textarea>' +
      '<div class="chip-row" style="margin-top:8px">' +
        '<button class="btn sm" type="button" id="sol-prompt-save">保存提示词</button>' +
        '<button class="btn ghost sm" type="button" id="sol-prompt-reset">恢复默认</button>' +
      '</div>' +
    '</div>';

    html += '<div class="console-block">' +
      '<div class="console-block-head">' +
        '<h4 class="console-block-title">单篇题解管理</h4>' +
        '<span class="console-dim">共 ' + solTotal + ' 题，当前显示 ' + solItems.length + ' 题</span>' +
      '</div>' +
      '<div class="chip-row console-search-row">' +
        '<input class="console-input" id="sol-q" maxlength="60" placeholder="按题号或标题搜索…" value="' + esc(solQuery) + '">' +
        '<button class="btn ghost sm" type="button" id="sol-search">搜索</button>' +
      '</div>' +
      '<div class="console-list">';

    if (!solItems.length) {
      html += '<p class="form-note">没有找到题目。</p>';
    }

    solItems.forEach(function (it) {
      var stTag = it.busy ? '<span class="tag">生成中</span>'
        : (it.queued ? '<span class="tag">排队重写</span>'
        : (it.off ? '<span class="tag plain">已停补</span>'
        : (it.has ? '<span class="tag jade">已有题解</span>' : '<span class="tag plain">待生成</span>')));
      var jPy = it.judge && it.judge.python3 ? ('Py:' + String(it.judge.python3.status || '').toUpperCase()) : '';
      var jCpp = it.judge && it.judge.cpp ? ('C++:' + String(it.judge.cpp.status || '').toUpperCase()) : '';
      var meta = [it.model || '', jPy, jCpp, it.at ? B8.dateTime(it.at) : ''].filter(Boolean).join(' · ');

      html += '<div class="console-row" style="grid-template-columns:minmax(0,1fr) auto">' +
        '<div class="console-main">' +
          '<div class="console-title">#' + esc(it.id) + ' ' + esc(it.title || '未命名') + ' ' + stTag + '</div>' +
          '<div class="console-meta">' + esc(meta || '暂无生成记录') + '</div>' +
          '<div class="console-sol-edit" id="sol-edit-' + esc(it.id) + '" hidden></div>' +
        '</div>' +
        '<div class="chip-row">' +
          '<button class="btn ghost sm" type="button" data-sol-edit="' + esc(it.id) + '">编辑</button>' +
          '<button class="btn ghost sm" type="button" data-sol-regen="' + esc(it.id) + '">重写</button>' +
          '<button class="btn ghost sm" type="button" data-sol-del="' + esc(it.id) + '">删除</button>' +
        '</div>' +
      '</div>';
    });
    html += '</div></div>';
    b.innerHTML = html;

    B8.on(document.getElementById('sol-prompt-save'), 'click', function () {
      var txt = (document.getElementById('sol-prompt-text') || {}).value || '';
      B8.sb.rpc('b8_lesson_ai_prompt_set', { p_token: tok(), p_text: txt })
        .then(function () { B8.toast('提示词已保存'); loadSolutions(); })
        .catch(function (err) { B8.toast(errText(err)); });
    });
    B8.on(document.getElementById('sol-prompt-reset'), 'click', function () {
      B8.sb.rpc('b8_lesson_ai_prompt_set', { p_token: tok(), p_text: '' })
        .then(function () { B8.toast('已恢复默认提示词'); loadSolutions(); })
        .catch(function (err) { B8.toast(errText(err)); });
    });
    var sq = document.getElementById('sol-q');
    var sb = document.getElementById('sol-search');
    if (sb) B8.on(sb, 'click', function () { solQuery = (sq && sq.value) || ''; loadSolutions(); });
    if (sq) B8.on(sq, 'keydown', function (e) { if (e.key === 'Enter') { solQuery = sq.value || ''; loadSolutions(); } });

    B8.qsa('[data-sol-regen]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        var pid = Number(btn.getAttribute('data-sol-regen'));
        btn.disabled = true;
        B8.sb.rpc('b8_lesson_ai_solution_admin', { p_token: tok(), p_problem_id: pid, p_action: 'regenerate' })
          .then(function () { B8.toast('已加入优先重写队列 #' + pid); loadSolutions(); })
          .catch(function (err) { btn.disabled = false; B8.toast(errText(err)); });
      });
    });
    B8.qsa('[data-sol-del]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        var pid = Number(btn.getAttribute('data-sol-del'));
        B8.confirm('删掉 #' + pid + ' 的 AI 题解？（删后不再自动补，点「重写」才会再生成）', {
          title: '删除 AI 题解', okText: '删除', danger: true
        }).then(function (ok) {
          if (!ok) return;
          btn.disabled = true;
          B8.sb.rpc('b8_lesson_ai_solution_admin', { p_token: tok(), p_problem_id: pid, p_action: 'delete' })
            .then(function () { B8.toast('已删除 #' + pid + ' 题解'); loadSolutions(); })
            .catch(function (err) { btn.disabled = false; B8.toast(errText(err)); });
        });
      });
    });
    B8.qsa('[data-sol-edit]', b).forEach(function (btn) {
      B8.on(btn, 'click', function () {
        var pid = Number(btn.getAttribute('data-sol-edit'));
        var box = document.getElementById('sol-edit-' + pid);
        if (!box) return;
        if (!box.hidden && solEditId === pid) { box.hidden = true; solEditId = 0; return; }
        solEditId = pid;
        box.hidden = false;
        box.innerHTML = '<p class="form-note">正在读取题解…</p>';
        B8.sb.rpc('b8_lesson_problem', { p_token: tok(), p_id: pid }).then(function (res) {
          var ai = (res && res.ai_solution) || {};
          var codes = Array.isArray(ai.codes) ? ai.codes : [];
          var py = '', cpp = '';
          codes.forEach(function (c) {
            if (c && /py/i.test(c.lang || '')) py = c.code || '';
            else if (c) cpp = c.code || '';
          });
          box.innerHTML =
            '<label class="console-label">思路正文</label>' +
            '<textarea class="console-textarea" rows="4" id="se-body-' + pid + '">' + esc(ai.body || '') + '</textarea>' +
            '<label class="console-label">Python 3 代码</label>' +
            '<textarea class="console-textarea" rows="5" id="se-py-' + pid + '">' + esc(py) + '</textarea>' +
            '<label class="console-label">C++17 代码</label>' +
            '<textarea class="console-textarea" rows="5" id="se-cpp-' + pid + '">' + esc(cpp) + '</textarea>' +
            '<div class="chip-row" style="margin-top:8px">' +
              '<button class="btn sm" type="button" id="se-save-' + pid + '">保存修改</button>' +
            '</div>';
          B8.on(document.getElementById('se-save-' + pid), 'click', function () {
            var sv = document.getElementById('se-save-' + pid);
            sv.disabled = true;
            var newCodes = [];
            var vPy = (document.getElementById('se-py-' + pid) || {}).value || '';
            var vCpp = (document.getElementById('se-cpp-' + pid) || {}).value || '';
            if (vPy.trim()) newCodes.push({ lang: 'python3', code: vPy });
            if (vCpp.trim()) newCodes.push({ lang: 'cpp', code: vCpp });
            B8.sb.rpc('b8_lesson_ai_solution_admin', {
              p_token: tok(),
              p_problem_id: pid,
              p_action: 'save',
              p_body: (document.getElementById('se-body-' + pid) || {}).value || '',
              p_codes: newCodes
            }).then(function () {
              B8.toast('已保存 #' + pid + ' 题解');
              loadSolutions();
            }).catch(function (err) {
              sv.disabled = false;
              B8.toast(errText(err));
            });
          });
        }).catch(function (err) {
          box.innerHTML = '<p class="form-status err">' + errText(err) + '</p>';
        });
      });
    });
  }

  /* ---------- 挂到 ⋯ 菜单 ---------- */
  function mount() {
    if (!B8.auth || !B8.auth.isSuper()) return;
    if (document.getElementById('console-open')) return;

    var host = document.querySelector('.header-tools');
    var nav = document.getElementById('nav');
    var menu = document.getElementById('more-menu');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'console-open';
    btn.className = menu ? 'console-menu-item' : (nav ? 'nav-link console-open-btn' : 'btn ghost sm console-open-btn');
    btn.textContent = '控制台';

    // 棋类 / 多人游戏：放进右上角的 ⋯ 菜单，不再占一层导航。
    if (menu) {
      btn.type = 'button';
      menu.appendChild(btn);
      var sep = document.createElement('span');
      sep.className = 'menu-sep';
      menu.appendChild(sep);
    } else if (nav) nav.appendChild(btn);
    else if (host) host.appendChild(btn);
    else return;

    B8.on(btn, 'click', function () {
      if (menu) menu.hidden = true;
      open();
    });
  }

  function boot() {
    if (!B8.auth) return;
    B8.auth.ready(mount);
    document.addEventListener('b8:auth', mount);
  }

  if (window.B8_TEST) {
    B8.console = {
      open: open,
      infoPaint: infoPaint,
      saveInfoLabel: saveInfoLabel,
      loadInfo: loadInfo,
      mergeVisitGroups: mergeVisitGroups,
      infoLabel: function () { return infoLabel; }
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
