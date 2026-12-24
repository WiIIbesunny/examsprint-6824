/* ExamSprint Mobile · 应用逻辑
 * 数据模型与桌面版兼容：localStorage 键 examsprint_courses
 * 课程: { id, name, examDate:'YYYY-MM-DD', priority:'high'|'medium'|'low', knowledgePoints:[{text, completed}] }
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'examsprint_courses';
  var RING_C = 2 * Math.PI * 52; // 与 CSS stroke-dasharray 326.726 对应
  var DAY = 86400000;

  var courses = [];
  var currentCourseId = null;
  var editingCourseId = null;
  var currentView = 'home';
  var sortMode = 'exam'; // exam | priority | progress
  var toastTimer = null;

  var $ = function (id) { return document.getElementById(id); };

  /* ---------------- 工具函数 ---------------- */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function today0() {
    var d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }

  // 'YYYY-MM-DD' 按本地日期解析，避免 UTC 偏移导致差一天
  function parseDate(str) {
    if (!str) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3]);
  }

  function daysUntil(dateStr) {
    var d = parseDate(dateStr);
    if (!d) return null;
    return Math.round((d - today0()) / DAY);
  }

  function isDone(p) { return !!p.completed; }

  function courseStats(c) {
    var total = c.knowledgePoints.length;
    var done = c.knowledgePoints.filter(isDone).length;
    return { done: done, total: total, percent: total ? Math.round(done / total * 100) : 0 };
  }

  function allStats() {
    var done = 0, total = 0;
    courses.forEach(function (c) { var s = courseStats(c); done += s.done; total += s.total; });
    return { done: done, total: total, percent: total ? Math.round(done / total * 100) : 0, courses: courses.length };
  }

  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1900);
  }

  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(courses)); } catch (e) { /* 存储不可用时静默降级 */ }
  }

  function load() {
    var saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    try {
      var data = JSON.parse(saved);
      if (Array.isArray(data)) {
        courses = data.filter(function (c) { return c && c.id && c.name && Array.isArray(c.knowledgePoints); })
          .map(function (c) {
            return {
              id: String(c.id), name: String(c.name), examDate: c.examDate || '',
              priority: (c.priority === 'high' || c.priority === 'low') ? c.priority : 'medium',
              knowledgePoints: c.knowledgePoints.map(function (p) {
                return { text: String(p.text), completed: !!p.completed };
              })
            };
          });
      }
    } catch (e) { courses = []; }
  }

  function findCourse(id) {
    for (var i = 0; i < courses.length; i++) if (courses[i].id === id) return courses[i];
    return null;
  }

  /* ---------------- 排序 ---------------- */

  var PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

  function sortedCourses() {
    var list = courses.slice();
    if (sortMode === 'priority') {
      list.sort(function (a, b) {
        return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
          (daysUntil(a.examDate) - daysUntil(b.examDate));
      });
    } else if (sortMode === 'progress') {
      list.sort(function (a, b) { return courseStats(b).percent - courseStats(a).percent; });
    } else {
      list.sort(function (a, b) {
        var da = daysUntil(a.examDate), db = daysUntil(b.examDate);
        if (da === null) return 1;
        if (db === null) return -1;
        return da - db || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      });
    }
    return list;
  }

  /* ---------------- 渲染：Hero ---------------- */

  function renderHero() {
    var s = allStats();
    $('ringValue').innerHTML = s.percent + '<span>%</span>';
    $('ringFill').style.strokeDashoffset = String(RING_C * (1 - s.percent / 100));
    $('statDone').textContent = s.done;
    $('statTotal').textContent = s.total;
    $('statCourses').textContent = s.courses;
    var demoMode = false;
    try { demoMode = localStorage.getItem('examsprint_demo_mode') === '1'; } catch (e) { /* ignore */ }
    $('demoTag').hidden = !demoMode;

    var next = getNextExam();
    if (next) {
      $('heroSub').textContent = '离「' + next.name + '」还有 ' + Math.max(0, daysUntil(next.examDate)) + ' 天';
    } else {
      $('heroSub').textContent = '期末冲刺助手';
    }
  }

  function getNextExam() {
    var best = null, bestDays = Infinity;
    courses.forEach(function (c) {
      var d = daysUntil(c.examDate);
      if (d !== null && d >= 0 && d < bestDays) { best = c; bestDays = d; }
    });
    return best;
  }

  /* ---------------- 渲染：首页 ---------------- */

  function renderHome() {
    var next = getNextExam();

    if (next) {
      var d = daysUntil(next.examDate);
      var st = courseStats(next);
      var dt = parseDate(next.examDate);
      var pill = $('countdownPill');
      pill.textContent = d === 0 ? '今天考试' : d === 1 ? '明天考试' : '还有 ' + d + ' 天';
      pill.className = 'pill' + (d <= 3 ? ' danger' : d <= 7 ? ' warn' : '');

      $('nextExamCard').innerHTML =
        '<div class="exam-card">' +
          '<div class="exam-card-top">' +
            '<div>' +
              '<div class="exam-name">' + esc(next.name) + '</div>' +
              '<div class="exam-date">' + (dt.getMonth() + 1) + ' 月 ' + dt.getDate() + ' 日 · ' + esc(priorityLabel(next.priority)) + '</div>' +
            '</div>' +
            '<div class="exam-days"><b>' + d + '</b><span>' + (d === 0 ? '就是今天' : '天后考试') + '</span></div>' +
          '</div>' +
          '<div class="exam-progress"><i style="width:' + st.percent + '%"></i></div>' +
          '<div class="exam-foot"><span>已掌握 ' + st.done + ' / ' + st.total + '</span><span>' + st.percent + '%</span></div>' +
        '</div>';
    } else {
      $('countdownPill').textContent = courses.length ? '暂无待考' : '未设置';
      $('countdownPill').className = 'pill' + (courses.length ? '' : ' warn');
      $('nextExamCard').innerHTML =
        '<div class="blank-card"><b>' + (courses.length ? '没有即将到来的考试' : '还没有课程') + '</b>' +
        (courses.length ? '已结束的考试不会出现在这里' : '点击底部 + 添加第一门课程') + '</div>';
    }

    // 今日目标
    var remaining = 0;
    courses.forEach(function (c) { remaining += c.knowledgePoints.filter(function (p) { return !isDone(p); }).length; });
    if (next && remaining > 0) {
      var days = Math.max(1, daysUntil(next.examDate));
      var perDay = Math.ceil(remaining / days);
      $('targetCard').innerHTML =
        '<div class="target-icon">🎯</div>' +
        '<div class="target-main">' +
          '<div class="target-num">' + perDay + '<small>个知识点 / 天</small></div>' +
          '<div class="target-desc">剩余 ' + remaining + ' 个待复习，距最近考试 ' + days + ' 天</div>' +
        '</div>';
    } else if (remaining === 0 && courses.length) {
      $('targetCard').innerHTML =
        '<div class="target-icon">🎉</div>' +
        '<div class="target-main">' +
          '<div class="target-num">全部掌握<small>太棒了</small></div>' +
          '<div class="target-desc">所有知识点都已标记完成，保持手感</div>' +
        '</div>';
    } else {
      $('targetCard').innerHTML =
        '<div class="target-icon">🎯</div>' +
        '<div class="target-main">' +
          '<div class="target-num">—<small>暂无目标</small></div>' +
          '<div class="target-desc">添加带考试日期的课程后自动生成每日计划</div>' +
        '</div>';
    }

    // 课程预览
    var list = sortedCourses();
    $('courseCountHint').textContent = list.length ? '共 ' + list.length + ' 门' : '';
    if (!list.length) {
      $('homeCourseList').innerHTML = '<div class="blank-card"><b>开始规划你的期末</b>添加课程，把知识点列成清单</div>';
    } else {
      $('homeCourseList').innerHTML = list.slice(0, 4).map(courseItemHTML).join('');
    }
  }

  function priorityLabel(p) {
    return p === 'high' ? '高优先级' : p === 'low' ? '低优先级' : '中优先级';
  }

  function courseItemHTML(c) {
    var st = courseStats(c);
    var d = daysUntil(c.examDate);
    var dt = parseDate(c.examDate);
    var meta = '<span>' + (dt ? (dt.getMonth() + 1) + '/' + dt.getDate() + ' 考试' : '未设日期') + '</span>' +
      '<span class="ci-dot"></span><span>' + st.done + '/' + st.total + '</span>';
    if (d !== null && d >= 0 && d <= 3) {
      meta += '<span class="ci-badge soon">' + (d === 0 ? '今天' : d + ' 天后') + '</span>';
    } else if (d !== null && d < 0) {
      meta += '<span class="ci-badge over">已结束</span>';
    }
    return '<div class="course-item priority-' + c.priority + (c.id === currentCourseId ? ' active' : '') + '" data-course-id="' + esc(c.id) + '">' +
      '<div class="ci-row"><div class="ci-name">' + esc(c.name) + '</div><div class="ci-pct">' + st.percent + '%</div></div>' +
      '<div class="ci-meta">' + meta + '</div>' +
      '<div class="ci-bar' + (st.percent === 100 ? ' complete' : '') + '"><i style="width:' + st.percent + '%"></i></div>' +
    '</div>';
  }

  /* ---------------- 渲染：课程列表 ---------------- */

  function renderCourses() {
    var list = sortedCourses();
    $('sortBtn').textContent = sortMode === 'exam' ? '按考试排序' : sortMode === 'priority' ? '按优先级排序' : '按进度排序';
    if (!list.length) {
      $('courseList').innerHTML = '<div class="blank-card"><b>还没有课程</b>点击底部 + 添加，每行写一个知识点</div>';
      return;
    }
    $('courseList').innerHTML = '<div class="mini-list">' + list.map(courseItemHTML).join('') + '</div>';
  }

  /* ---------------- 渲染：课程详情 ---------------- */

  function renderDetail() {
    var c = findCourse(currentCourseId);
    var el = $('view-detail');
    if (!c) {
      el.innerHTML = '<div class="detail-empty"><span class="big">📖</span>还没有选中课程<br>先去「课程」里选一门，或点 + 新建</div>';
      return;
    }
    var st = courseStats(c);
    var d = daysUntil(c.examDate);
    var dt = parseDate(c.examDate);
    var daysText = d === null ? '—' : d > 0 ? d + ' 天' : d === 0 ? '今天' : '已结束';

    var rows = c.knowledgePoints.map(function (p, i) {
      return '<div class="knowledge-item' + (p.completed ? ' completed' : '') + '" data-toggle="' + i + '" role="checkbox" aria-checked="' + (p.completed ? 'true' : 'false') + '">' +
        '<span class="k-check"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#0c2a22" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>' +
        '<span class="k-text">' + esc(p.text) + '</span>' +
      '</div>';
    }).join('');

    el.innerHTML =
      '<div class="detail-head">' +
        '<div><div class="detail-title">' + esc(c.name) + '</div>' +
        '<div class="detail-sub">' + (dt ? (dt.getFullYear() + ' 年 ' + (dt.getMonth() + 1) + ' 月 ' + dt.getDate() + ' 日考试') : '未设置考试日期') + ' · ' + esc(priorityLabel(c.priority)) + '</div></div>' +
        '<div class="detail-actions">' +
          '<button class="chip-btn" data-action="edit">编辑</button>' +
          '<button class="chip-btn danger" data-action="delete">删除</button>' +
        '</div>' +
      '</div>' +
      '<div class="detail-metrics">' +
        '<div class="metric"><div class="metric-v">' + st.percent + '%</div><div class="metric-l">完成度</div></div>' +
        '<div class="metric"><div class="metric-v">' + st.done + '/' + st.total + '</div><div class="metric-l">已掌握</div></div>' +
        '<div class="metric"><div class="metric-v">' + daysText + '</div><div class="metric-l">距考试</div></div>' +
      '</div>' +
      '<div class="section-head"><h2>知识点清单</h2>' +
        '<div class="batch-actions">' +
          '<button class="ghost-btn" data-action="all-done">全部完成</button>' +
          '<button class="ghost-btn" data-action="all-todo">重置</button>' +
        '</div>' +
      '</div>' +
      '<div class="knowledge-list" id="knowledgeList">' + rows + '</div>' +
      '<div class="list-bottom-space"></div>';
  }

  /* ---------------- 视图切换 ---------------- */

  function showView(name) {
    if (name === 'detail' && !findCourse(currentCourseId)) {
      var first = sortedCourses()[0];
      currentCourseId = first ? first.id : null;
    }
    currentView = name;
    $('app').classList.toggle('compact-hero', name !== 'home');
    ['home', 'courses', 'detail', 'me'].forEach(function (v) {
      $('view-' + v).classList.toggle('active', v === name);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
      t.classList.toggle('active', t.getAttribute('data-view') === name);
    });
    var target = $('view-' + name);
    if (target) target.scrollTop = 0;
    renderAll();
  }

  function renderAll() {
    renderHero();
    renderHome();
    renderCourses();
    renderDetail();
  }

  /* ---------------- 操作：课程 ---------------- */

  function openSheet(course) {
    editingCourseId = course ? course.id : null;
    $('sheetTitle').textContent = course ? '编辑课程' : '添加课程';
    $('courseName').value = course ? course.name : '';
    $('examDate').value = course ? course.examDate : '';
    $('dateField').classList.toggle('has-value', !!$('examDate').value);
    $('priority').value = course ? course.priority : 'medium';
    $('knowledgePoints').value = course ? course.knowledgePoints.map(function (p) { return p.text; }).join('\n') : '';
    $('sheetMask').classList.add('show');
    $('sheet').classList.add('show');
  }

  function closeSheet() {
    $('sheetMask').classList.remove('show');
    $('sheet').classList.remove('show');
    editingCourseId = null;
  }

  function syncDateHint() {
    var wrap = $('dateField');
    if (wrap) wrap.classList.toggle('has-value', !!$('examDate').value);
  }

  function saveCourse() {
    var name = $('courseName').value.trim();
    var date = $('examDate').value;
    var pri = $('priority').value;
    var lines = $('knowledgePoints').value.split(/\r?\n/).map(function (t) { return t.trim(); }).filter(Boolean);

    if (!name) { toast('请填写课程名称'); return; }
    if (!date) { toast('请选择考试日期'); return; }
    if (!lines.length) { toast('至少添加一个知识点'); return; }

    if (editingCourseId) {
      var c = findCourse(editingCourseId);
      if (c) {
        var old = {};
        c.knowledgePoints.forEach(function (p) { old[p.text] = p.completed; });
        c.name = name; c.examDate = date; c.priority = pri;
        // 同名知识点保留完成状态，新增的默认未完成
        c.knowledgePoints = lines.map(function (t, i) {
          return { text: t, completed: Object.prototype.hasOwnProperty.call(old, t) ? old[t] : false };
        });
        currentCourseId = c.id;
      }
      persist(); closeSheet(); renderAll();
      toast('已保存修改');
    } else {
      var nc = { id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name, examDate: date, priority: pri,
        knowledgePoints: lines.map(function (t) { return { text: t, completed: false }; }) };
      courses.push(nc);
      if (!currentCourseId) currentCourseId = nc.id;
      persist(); closeSheet(); renderAll();
      toast('已添加「' + name + '」');
    }
  }

  function editCurrent() {
    var c = findCourse(currentCourseId);
    if (c) openSheet(c);
  }

  function deleteCourse(id) {
    var c = findCourse(id);
    if (!c) return;
    var ok = confirm('确定删除「' + c.name + '」吗？\n该课程的 ' + c.knowledgePoints.length + ' 个知识点将一并删除，且无法恢复。');
    if (!ok) return;
    courses = courses.filter(function (x) { return x.id !== id; });
    if (currentCourseId === id) {
      var next = sortedCourses()[0];
      currentCourseId = next ? next.id : null;
    }
    persist(); renderAll();
    toast('已删除');
  }

  function toggleKnowledge(courseId, index) {
    var c = findCourse(courseId);
    if (!c || !c.knowledgePoints[index]) return;
    c.knowledgePoints[index].completed = !c.knowledgePoints[index].completed;
    persist(); renderAll();
  }

  function setAll(courseId, done) {
    var c = findCourse(courseId);
    if (!c) return;
    c.knowledgePoints.forEach(function (p) { p.completed = done; });
    persist(); renderAll();
    toast(done ? '已全部标记为掌握' : '已重置为待复习');
  }

  /* ---------------- 操作：数据 ---------------- */

  function exportData() {
    if (!courses.length) { toast('暂无数据可导出'); return; }
    var payload = { app: 'ExamSprint', version: '1.1.0', exportDate: new Date().toISOString(), courses: courses };
    var json = JSON.stringify(payload, null, 2);
    var filename = 'examsprint-' + new Date().toISOString().slice(0, 10) + '.json';
    try {
      var blob = new Blob([json], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      toast('已导出 ' + filename);
    } catch (e) {
      toast('导出失败，请检查存储权限');
    }
  }

  function importData(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (ev) {
      try {
        var data = JSON.parse(ev.target.result);
        var arr = Array.isArray(data) ? data : data && data.courses;
        if (!Array.isArray(arr)) { toast('文件格式不正确'); return; }
        var valid = arr.filter(function (c) { return c && c.name && Array.isArray(c.knowledgePoints); });
        if (!valid.length) { toast('文件里没有有效课程'); return; }
        var ok = confirm('导入 「' + file.name + '」 将覆盖当前 ' + courses.length + ' 门课程，继续吗？');
        if (!ok) return;
        courses = valid.map(function (c, i) {
          return { id: String(c.id || ('imp' + Date.now().toString(36) + i)), name: String(c.name), examDate: c.examDate || '',
            priority: (c.priority === 'high' || c.priority === 'low') ? c.priority : 'medium',
            knowledgePoints: c.knowledgePoints.map(function (p) { return { text: String(p.text == null ? p : p.text), completed: !!p.completed }; }) };
        });
        currentCourseId = sortedCourses().length ? sortedCourses()[0].id : null;
        persist(); renderAll();
        toast('导入成功，共 ' + courses.length + ' 门课程');
      } catch (e) {
        toast('解析失败：不是有效的 JSON');
      }
    };
    reader.readAsText(file);
  }

  function clearAll() {
    if (!courses.length) { toast('当前没有数据'); return; }
    if (!confirm('确定清空全部 ' + courses.length + ' 门课程吗？\n此操作不可撤销，建议先导出备份。')) return;
    courses = []; currentCourseId = null;
    try { localStorage.removeItem('examsprint_demo_mode'); } catch (e) { /* ignore */ }
    persist(); renderAll();
    toast('已清空');
  }

  /* ---------------- 事件绑定 ---------------- */

  function bindEvents() {
    // 底部导航
    document.querySelectorAll('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () { showView(tab.getAttribute('data-view')); });
    });
    $('fabAdd').addEventListener('click', function () { openSheet(null); });
    $('examDate').addEventListener('input', syncDateHint);
    $('examDate').addEventListener('change', syncDateHint);
    $('settingsBtn').addEventListener('click', function () { showView('me'); });

    // 弹层
    $('sheetClose').addEventListener('click', closeSheet);
    $('sheetCancel').addEventListener('click', closeSheet);
    $('sheetMask').addEventListener('click', closeSheet);
    $('saveCourseBtn').addEventListener('click', saveCourse);
    $('sheet').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) saveCourse();
    });

    // 课程条目点击（首页 / 课程列表 共用 data-course-id）
    document.body.addEventListener('click', function (e) {
      var item = e.target.closest('[data-course-id]');
      if (!item) return;
      currentCourseId = item.getAttribute('data-course-id');
      showView('detail');
    });

    // 详情页交互（事件委托）
    $('view-detail').addEventListener('click', function (e) {
      var row = e.target.closest('[data-toggle]');
      if (row) {
        toggleKnowledge(currentCourseId, parseInt(row.getAttribute('data-toggle'), 10));
        return;
      }
      var btn = e.target.closest('[data-action]');
      if (!btn) return;
      var act = btn.getAttribute('data-action');
      if (act === 'edit') editCurrent();
      else if (act === 'delete') deleteCourse(currentCourseId);
      else if (act === 'all-done') setAll(currentCourseId, true);
      else if (act === 'all-todo') setAll(currentCourseId, false);
    });

    // 排序切换
    $('sortBtn').addEventListener('click', function () {
      sortMode = sortMode === 'exam' ? 'priority' : sortMode === 'priority' ? 'progress' : 'exam';
      renderCourses();
      renderHome();
    });

    // 数据管理
    $('exportBtn').addEventListener('click', exportData);
    $('importBtn').addEventListener('click', function () { $('importFile').click(); });
    $('importFile').addEventListener('change', function (e) {
      importData(e.target.files[0]);
      e.target.value = '';
    });
    $('clearBtn').addEventListener('click', clearAll);

    // 返回键 / Esc 关闭弹层
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && $('sheet').classList.contains('show')) closeSheet();
    });
  }

  /* ---------------- 启动 ---------------- */

  function init() {
    load();
    bindEvents();
    if (!currentCourseId && courses.length) {
      currentCourseId = sortedCourses()[0].id;
    }
    renderAll();
    showView('home');
  }

  // 暴露给自动化测试使用（只读 + 数据注入）
  window.__examSprint = {
    version: '1.1.0',
    getCourses: function () { return JSON.parse(JSON.stringify(courses)); },
    setCourses: function (list) { courses = list; persist(); renderAll(); },
    setDemoMode: function (on) {
      try { localStorage.setItem('examsprint_demo_mode', on ? '1' : '0'); } catch (e) { /* ignore */ }
      renderAll();
    },
    showView: showView,
    getView: function () { return currentView; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
