/* ============================================================
   B8 · 站内通知（超管在控制台发布，首页和棋室共用）
   ------------------------------------------------------------
   页面里放两个空盒子，脚本自己找：

     <div data-notice="top"></div>     置顶通知：页面最上面
     <div data-notice="inline"></div>  普通通知：放在「正在对弈」上方

   页面没有 top 盒子时，置顶通知退回 inline 盒子，不会丢。

   · 单次通知：发出去一直留着，谁点 × 谁就不再看到
     （登录用户记数据库 b8_notice_seen，换设备也关着；游客只记本机）。
   · 时段通知：只在 starts_at ~ expires_at 之间可见，过点自动消失。
   · 数据来自 b8_notice_list；数据库没跑最新 install-all.sql（函数不存在）
     就静默不显示，不打扰页面其它内容。
   ============================================================ */
(function () {
  'use strict';

  var B8 = window.B8 = window.B8 || {};
  if (B8.noticeBar) return;

  var KEY = 'b8notice.closed';
  var TTL = 45000;
  var state = { items: [], sched: [], at: 0, schedAt: 0, busy: false, api: true };
  var mounts = [];
  var timer = 0;

  function esc(s) { return B8.esc ? B8.esc(s == null ? '' : s) : String(s == null ? '' : s); }
  function isHomePage() {
    var p = String(location.pathname || '').replace(/\/+$/, '');
    return p === '' || p === '/' || /\/index\.html?$/i.test(p);
  }
  function logged() { return !!(B8.auth && B8.auth.isLogged && B8.auth.isLogged()); }
  function token() { return (B8.auth && B8.auth.memberToken && B8.auth.memberToken()) || ''; }
  function rpcReady() { return !!(B8.sb && B8.sb.ready && B8.sb.rpc); }

  function readClosed() {
    try {
      var raw = localStorage.getItem(KEY);
      var v = raw ? JSON.parse(raw) : null;
      if (!Array.isArray(v)) return [];
      return v.map(Number).filter(function (x) { return isFinite(x); });
    } catch (e) { return []; }
  }

  function writeClosed(ids) {
    try { localStorage.setItem(KEY, JSON.stringify(ids.slice(-200))); } catch (e) {}
  }

  function isClosed(id) { return readClosed().indexOf(Number(id)) >= 0; }

  function rememberClosed(id) {
    var ids = readClosed().filter(function (x) { return x !== Number(id); });
    ids.push(Number(id));
    writeClosed(ids);
  }

  function toast(msg) { if (B8.toast) B8.toast(msg); }

  function missingFn(err) {
    if (!err) return false;
    if (err.status === 404) return true;
    return /does not exist|schema cache|Could not find the function|还没建好/i.test(err.message || '');
  }

  /* ---------- 时间 ---------- */
  function clock(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var hm = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    if (d.toDateString() === new Date().toDateString()) return hm;
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm;
  }

  function ago(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var s = Math.max(0, Math.round((Date.now() - d.getTime()) / 1000));
    if (s < 60) return '刚刚';
    if (s < 3600) return Math.floor(s / 60) + ' 分钟前';
    if (s < 86400) return Math.floor(s / 3600) + ' 小时前';
    return Math.floor(s / 86400) + ' 天前';
  }

  function metaOf(n) {
    var bits = [];
    if (n.at) bits.push(ago(n.at));
    if (n.kind === 'period' && n.expires) {
      var c = clock(n.expires);
      if (c) bits.push('到 ' + c + ' 前有效');
    }
    return bits.join(' · ');
  }

  /* ---------- 破纪录通知：点一下就跳到那个游戏 ----------
     服务端 b8_score_add 发的通知标题固定是「新纪录 · <项目名>」，
     项目名和 b8_score_add 里的 case 一一对应，这里翻成页面地址。
     首页四个小游戏支持 #2048 / #memory / #schulte / #mines 直接打开。 */
  /* v4.9.0：通知里如果直接带了游戏 key（drawguess / rps …），显示时统一翻成中文 */
  var GAME_CN = {
    drawguess: '你画我猜',
    rps: '石头剪刀布',
    quoridor: '步步为营',
    graphwar: '函数大战'
  };
  function cnText(s) {
    return String(s == null ? '' : s).replace(/\b(drawguess|rps|quoridor|graphwar)\b/gi, function (m) {
      return GAME_CN[m.toLowerCase()] || m;
    });
  }

  var RECORD_GO = {
    '2048': 'index.html#2048',
    '记忆翻牌': 'index.html#memory',
    '舒尔特方格': 'index.html#schulte',
    '扫雷 · 初级': 'index.html#mines',
    '扫雷 · 中级': 'index.html#mines',
    '扫雷 · 高级': 'index.html#mines',
    '钢琴辉': 'piano.html',
    '合成小辉辉': 'suika.html',
    '记忆数字': 'memorynum.html',
    '手速测试': 'clickspeed.html',
    '反应时间': 'reaction.html',
    '数独': 'sudoku.html',
    '你画我猜': 'arcade.html',
    '石头剪刀布': 'arcade.html',
    '步步为营': 'arcade.html',
    '函数大战': 'arcade.html'
  };

  /* 有些纪录标题直接带原始 key（如「新纪录 · piano:elise:extreme」），
     取冒号前那一段按前缀兜一层。 */
  var KEY_GO = {
    '2048': 'index.html#2048',
    'memory': 'index.html#memory',
    'schulte': 'index.html#schulte',
    'mines': 'index.html#mines',
    'piano': 'piano.html',
    'suika': 'suika.html',
    'memnum': 'memorynum.html',
    'memorynum': 'memorynum.html',
    'clickspeed': 'clickspeed.html',
    'clickspeed2': 'clickspeed.html',
    'reflex': 'reaction.html',
    'reaction': 'reaction.html',
    'sudoku': 'sudoku.html',
    'hb': 'benchmark.html',
    'ns': 'numbersense.html'
  };

  // 已经在这一页了，就只改 hash（不整页重载）
  function goDest(go) {
    var at = String(go).indexOf('#');
    var page = at >= 0 ? go.slice(0, at) : go;
    var hash = at >= 0 ? go.slice(at) : '';
    var cur = (location.pathname.split('/').pop() || '');
    if (cur === page || (page === 'index.html' && (cur === '' || cur === 'index.html')) ||
        (page === '' && (cur === '' || cur === 'index.html'))) return hash || go;
    return go;
  }

  function recordGo(n) {
    var t = cnText(n && n.title || '');
    // v4.3.8：发起投票后自动发的通知，点一下回到首页投票区
    if (/^新投票/.test(t) || /^投票 ·/.test(t)) return 'index.html#vote';
    if (t.indexOf('新纪录') < 0) return '';
    // 「新纪录 · 钢琴辉」→「钢琴辉」
    var label = t.replace(/^[^·]*·\s*/, '').trim();
    if (RECORD_GO[label]) return RECORD_GO[label];
    // 「你画我猜 接龙」这类带后缀的，也认前缀
    for (var cn in GAME_CN) {
      if (!GAME_CN.hasOwnProperty(cn)) continue;
      if (label.indexOf(GAME_CN[cn]) === 0) return 'arcade.html';
    }
    if (/^人类基准/.test(label)) return 'benchmark.html';
    if (/^数感/.test(label)) return 'numbersense.html';
    var key = label.split(':')[0].trim().toLowerCase();
    if (KEY_GO[key]) return KEY_GO[key];
    return '';
  }

  /* ---------- 数据 ---------- */
  function load(force) {
    if (!rpcReady()) return;
    if (state.busy) return;
    if (!force && Date.now() - state.at < TTL) return;
    state.busy = true;
    B8.sb.rpc('b8_notice_list', { p_token: logged() ? token() : null })
      .then(function (rows) {
        state.items = (rows || []).map(function (r) {
          return {
            id: Number(r.id),
            kind: r.kind === 'period' ? 'period' : 'once',
            pinned: !!r.pinned,
            level: r.level === 'warn' ? 'warn' : 'info',
            title: String(r.title || ''),
            body: String(r.body || ''),
            at: r.created_at || '',
            expires: r.expires_at || '',
            closed: !!r.dismissed || isClosed(r.id)
          };
        });
        state.api = true;
        state.at = Date.now();
        render();
      })
      .catch(function (err) {
        state.at = Date.now();
        if (missingFn(err)) {
          state.api = false;
          state.items = [];
          render();
        } else if (window.console) {
          console.warn('[notice] 读取失败', err);
        }
      })
      .then(function () { state.busy = false; });
  }

  /* ---------- v4.6.0：24 小时内的预约棋局 ----------
     所有人（含游客）都能在首页看到；点一下直接进那间棋室。 */
  var SCHED_GAME = {
    xiangqi: '中国象棋', chess: '国际象棋', go: '围棋',
    gomoku: '五子棋', draughts: '国际跳棋'
  };

  function schedTitle(n) {
    var d = new Date(Number(n.scheduled_at) || 0);
    if (isNaN(d.getTime())) return '预约棋局';
    var hm = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    var md = (d.getMonth() + 1) + '/' + d.getDate();
    return '预约棋局 · ' + md + ' ' + hm;
  }

  function schedLeftText(ms) {
    var diff = Number(ms) - Date.now();
    if (!isFinite(diff)) return '';
    if (diff <= 0) return '即将开始';
    var mins = Math.ceil(diff / 60000);
    if (mins < 60) return mins + ' 分钟后开始';
    return Math.floor(mins / 60) + ' 小时 ' + (mins % 60 ? (mins % 60) + ' 分钟后开始' : '后开始');
  }

  function loadSched(force) {
    if (!rpcReady()) return;
    if (!force && Date.now() - state.schedAt < 60000) return;
    state.schedAt = Date.now();
    B8.sb.rpc('b8_board_soon_list', { p_limit: 12 })
      .then(function (rows) {
        state.sched = (rows || []).map(function (r) {
          var when = Number(r.scheduled_at) || 0;
          return {
            id: 'sched:' + (r.code || ''),
            sched: true,
            noClose: true,
            pinned: false,
            game: r.game,
            code: r.code,
            scheduled_at: when,
            title: schedTitle({ scheduled_at: when }),
            body: (r.host_name || '先手') + ' vs ' + (r.guest_name || '后手') +
              ' · ' + (SCHED_GAME[r.game] || r.game || '') +
              (r.timed ? ' · ' + r.minutes + ' 分钟' : ' · 不限时'),
            go: r.code ? ('https://bhsf202808.fun/board.html?code=' + encodeURIComponent(r.code)) : ''
          };
        });
        render();
      })
      .catch(function () { /* 数据库还没更新时静默 */ });
  }

  /* ---------- 渲染 ---------- */
  function nodeFor(n) {
    var wrap = document.createElement('div');
    wrap.className = 'ntc' + (n.pinned ? ' is-pinned' : '') + (n.level === 'warn' ? ' is-warn' : '') +
      (n.sched ? ' is-sched' : '');

    var main = document.createElement('div');
    main.className = 'ntc-main';

    var kick = document.createElement('span');
    kick.className = 'ntc-kicker';
    kick.textContent = n.sched ? '预约棋局 · 不到一天'
      : ((n.pinned ? '置顶通知' : '通知') + (n.kind === 'period' ? ' · 限时' : ''));
    main.appendChild(kick);

    var title = document.createElement('b');
    title.className = 'ntc-title';
    title.textContent = cnText(n.title);
    main.appendChild(title);

    if (n.body) {
      var body = document.createElement('p');
      body.className = 'ntc-body';
      body.textContent = cnText(n.body);
      main.appendChild(body);
    }

    var meta = n.sched ? schedLeftText(n.scheduled_at) : metaOf(n);
    if (meta) {
      var m = document.createElement('span');
      m.className = 'ntc-meta';
      m.textContent = meta;
      main.appendChild(m);
    }

    // 破纪录通知：点进对应游戏；新投票通知：点回首页投票区；预约棋局：进棋室
    var go = n.sched ? (n.go || '') : recordGo(n);
    if (go) {
      var isVote = go.indexOf('#vote') >= 0;
      var goText = n.sched ? '进棋室 →' : (isVote ? '去投票 →' : '去挑战 →');
      var goTitle = n.sched
        ? '点一下进入这间预约棋室'
        : (isVote
          ? '点一下打开投票'
          : ('点一下去玩「' + String(n.title || '').replace(/^.*·\s*/, '') + '」'));
      wrap.className += ' is-link';
      wrap.setAttribute('role', 'link');
      wrap.setAttribute('tabindex', '0');
      wrap.setAttribute('title', goTitle);
      var goHint = document.createElement('span');
      goHint.className = 'ntc-go';
      goHint.textContent = goText;
      main.appendChild(goHint);
      wrap.addEventListener('click', function (ev) {
        if (ev.target && ev.target.closest && ev.target.closest('.ntc-x')) return;
        location.href = goDest(go);
      });
      wrap.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); location.href = goDest(go); }
      });
    }
    wrap.appendChild(main);

    if (!n.noClose) {
      var x = document.createElement('button');
      x.type = 'button';
      x.className = 'ntc-x';
      x.title = '关闭这条通知';
      x.setAttribute('aria-label', '关闭通知：' + n.title);
      x.textContent = '×';
      x.addEventListener('click', function () { closeNotice(n); });
      wrap.appendChild(x);
    }
    return wrap;
  }

  function fill(box, list) {
    if (!box) return;
    box.innerHTML = '';
    if (!list.length) { box.hidden = true; return; }
    for (var i = 0; i < list.length; i++) box.appendChild(nodeFor(list[i]));
    box.hidden = false;
  }

  function findMounts() {
    var all = document.querySelectorAll('[data-notice]');
    var top = null, inline = null, any = null;
    for (var i = 0; i < all.length; i++) {
      var kind = all[i].getAttribute('data-notice');
      if (kind === 'top') top = all[i];
      else if (kind === 'inline') inline = all[i];
      if (!any) any = all[i];
    }
    // 小游戏页（数独 / 基准 / 数感 / 手速等）没有通知挂载点：自动补一个，
    // 破纪录后从别的页面进来也能看到通知。
    if (!all.length && document.body) {
      var auto = document.createElement('div');
      auto.className = 'notice-top wrap';
      auto.setAttribute('data-notice', 'top');
      auto.hidden = true;
      document.body.insertBefore(auto, document.body.firstChild);
      top = auto;
    }
    mounts = [top, inline || any];
    return mounts;
  }

  function render() {
    if (!mounts.length) findMounts();
    var live = (state.items || []).filter(function (n) { return !n.closed; });
    var pinned = [], plain = [];
    for (var i = 0; i < live.length; i++) (live[i].pinned ? pinned : plain).push(live[i]);
    // 预约棋局排在普通通知最前面：不到一天才出现，所有人都能看到
    var sched = (state.sched || []).slice();
    plain = sched.concat(plain);

    var top = mounts[0] || null;
    var inline = mounts[1] || null;
    // 没有置顶位就并到普通位，别把通知丢了
    if (!top) { plain = pinned.concat(plain); pinned = []; }

    fill(top, pinned);
    fill(inline, plain);
  }

  function closeNotice(n) {
    if (!n) return;
    n.closed = true;
    rememberClosed(n.id);
    if (logged() && rpcReady()) {
      B8.sb.rpc('b8_notice_dismiss', { p_token: token(), p_id: n.id })
        .catch(function () {});
    }
    render();
    toast('已关闭这条通知');
  }

  /* ---------- 启动 ---------- */
  // 通知只在首页显示；其他页面不挂载、不请求、不轮询。
  if (!isHomePage()) {
    var nodes = document.querySelectorAll('[data-notice], .notice-top');
    for (var ni = 0; ni < nodes.length; ni++) {
      nodes[ni].hidden = true;
      nodes[ni].innerHTML = '';
    }
    var noop = function () {};
    B8.noticeBar = {
      load: noop, loadSched: noop, render: noop, closeNotice: noop,
      metaOf: function () { return {}; }, state: state, isClosed: isClosed
    };
    return;
  }

  function start() {
    findMounts();
    if (!mounts.length) return;
    load(true);
    loadSched(true);
  }

  function applyPush(rows) {
    if (!mounts.length) findMounts();
    if (!mounts.length) return;
    var closedMap = {};
    for (var i = 0; i < state.items.length; i++) {
      if (state.items[i] && state.items[i].closed) closedMap[state.items[i].id] = true;
    }
    state.items = (rows || []).map(function (r) {
      var id = Number(r.id);
      return {
        id: id,
        kind: r.kind === 'period' ? 'period' : 'once',
        pinned: !!r.pinned,
        level: r.level === 'warn' ? 'warn' : 'info',
        title: String(r.title || ''),
        body: String(r.body || ''),
        at: r.created_at || '',
        expires: r.expires_at || '',
        closed: !!r.dismissed || !!closedMap[id] || isClosed(id)
      };
    });
    state.api = true;
    state.at = Date.now();
    render();
  }

  var api = {
    load: load,
    loadSched: loadSched,
    render: render,
    closeNotice: closeNotice,
    metaOf: metaOf,
    state: state,
    isClosed: isClosed
  };
  B8.noticeBar = api;

  document.addEventListener('b8:ws-notice', function (ev) {
    applyPush(ev && ev.detail ? ev.detail : []);
  });
  if (B8.auth && B8.auth.ready) {
    B8.auth.ready(function () { load(true); });
  }
  document.addEventListener('b8:auth', function () { load(true); });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
