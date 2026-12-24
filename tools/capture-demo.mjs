// 从 Android 模拟器里真实运行的 APK 抓取演示截图与操作录屏。
// 数据全部为合成演示数据，并会在界面顶部显示「演示数据」标记。
// 用法：node tools/capture-demo.mjs
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(import.meta.dirname, '..');
const SHOTS = path.join(ROOT, 'screenshots');
const SERIAL = process.env.EXAMSPRINT_SERIAL || 'emulator-5554';
const ADB = path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk', 'platform-tools', 'adb.exe');
const PORT = 9222;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);

fs.mkdirSync(SHOTS, { recursive: true });

function adb(...args) {
  const r = spawnSync(ADB, ['-s', SERIAL, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`adb ${args.join(' ')} -> ${r.status}\n${r.stderr}`);
  return r.stdout;
}

function ymd(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function plusDays(n) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return ymd(d);
}

// ---------- 合成演示数据（非真实用户数据） ----------
const pts = (items) => items.map(([text, completed]) => ({ text, completed }));
const DEMO = [
  {
    id: 'demo-calc', name: '高等数学', examDate: plusDays(4), priority: 'high',
    knowledgePoints: pts([
      ['函数与极限', true], ['导数与微分', true], ['微分中值定理', true],
      ['不定积分', true], ['定积分的应用', true], ['多元函数微分学', false],
      ['二重积分', false], ['无穷级数', false], ['常微分方程', false],
      ['曲线积分与曲面积分', false], ['向量代数与空间解析几何', false], ['综合模拟卷（一）', false],
    ]),
  },
  {
    id: 'demo-ds', name: '数据结构与算法', examDate: plusDays(7), priority: 'medium',
    knowledgePoints: pts([
      ['线性表与链表', true], ['栈与队列', true], ['二叉树遍历', true], ['图的最短路径', true],
      ['哈希表与冲突处理', false], ['排序算法对比', false], ['动态规划入门', false],
      ['贪心算法', false], ['B 树与 B+ 树', false], ['综合真题演练', false],
    ]),
  },
  {
    id: 'demo-english', name: '大学英语（四级冲刺）', examDate: plusDays(12), priority: 'medium',
    knowledgePoints: pts([
      ['核心词汇 Unit 1–5', true], ['听力长对话技巧', true], ['阅读理解：细节题', false],
      ['阅读理解：主旨题', false], ['选词填空技巧', false], ['翻译：中国文化类表达', false],
      ['写作：议论文模板', false], ['全真模拟一套', false],
    ]),
  },
  {
    id: 'demo-linear', name: '线性代数', examDate: plusDays(18), priority: 'low',
    knowledgePoints: pts([
      ['行列式计算', true], ['矩阵的初等变换', false], ['向量组的线性相关性', false],
      ['线性方程组解的结构', false], ['特征值与特征向量', false], ['二次型与标准形', false],
    ]),
  },
];

// ---------- 连接真实 WebView ----------
// 进程不存在时 pidof 退出码为 1，这里视为正常的「未运行」
const getPid = () => {
  try { return adb('shell', 'pidof', 'com.examsprint.app').trim(); } catch { return ''; }
};
let pid = '';
for (let i = 0; i < 6 && !pid; i++) {
  pid = getPid();
  if (!pid) await sleep(500);
}
if (!pid) {
  adb('shell', 'am', 'start', '-n', 'com.examsprint.app/.MainActivity');
  // 模拟器使用软件 GPU，冷启动首次绘制可能需要 10 秒左右
  for (let i = 0; i < 60 && !pid; i++) {
    await sleep(500);
    pid = getPid();
  }
}
if (!pid) throw new Error('ExamSprint 未在模拟器中运行');
try { adb('forward', `--remove`, `tcp:${PORT}`); } catch { /* no previous forward */ }
adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);

// 冷启动时调试目标会先以 attached:false / empty:true 出现，需等到 WebView 真正附着并完成布局
let target = null;
let meta = null;
for (let i = 0; i < 120 && !target; i++) {
  await sleep(500);
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
    if (res.ok) {
      const list = await res.json();
      const cand = list.find((t) => t.type === 'page' && String(t.url).includes('localhost'));
      if (cand) {
        let d = {};
        try { d = JSON.parse(cand.description || '{}'); } catch { /* 描述尚未就绪 */ }
        if (d.attached === true && d.empty === false && d.width > 0 && d.height > 500) {
          target = cand;
          meta = d;
        }
      }
    }
  } catch { /* WebView 尚未注册调试套接字或尚未完成布局，继续等待 */ }
}
if (!target) throw new Error('未找到已完成布局的 ExamSprint WebView 调试目标');
const browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${PORT}`, defaultViewport: null });
const pages = await browser.pages();
const page = pages.find((p) => p.url().includes('localhost')) || pages[0];
await page.bringToFront();

// 以真实设备像素计算点击坐标：CSS 像素 * 缩放 + WebView 在屏幕上的偏移
const geo = await page.evaluate(() => ({ iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio }));
const SX = meta.width / geo.iw;
const SY = meta.height / geo.ih;
if (!Number.isFinite(SX) || !Number.isFinite(SY) || SX <= 0 || SY <= 0) throw new Error('无法计算 WebView 到设备屏幕的坐标映射');
log('viewport meta:', JSON.stringify(meta), 'css:', JSON.stringify(geo), 'scale:', SX.toFixed(4), SY.toFixed(4));

async function rectOf(sel) {
  return page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top, bottom: r.bottom, w: r.width, h: r.height };
  }, sel);
}

// 底部导航栏顶部的 CSS y，点击目标必须在其上方且可见
const TAB_TOP = (await rectOf('.tabbar')).top;

async function tap(sel, label) {
  let r = await rectOf(sel);
  if (!r) throw new Error('tap: 找不到元素 ' + sel);
  // 底部导航和底部弹层固定悬浮在滚动区之上，不受 TAB_TOP 限制
  const inOverlay = await page.evaluate((s) => !!(document.querySelector(s) && document.querySelector(s).closest('.tabbar, .sheet')), sel);
  if (!inOverlay) {
    // 内容区元素：若被底部导航遮挡或超出可视区域，先滚动到中间再重新测量
    if (r.top < 45 || r.bottom > TAB_TOP) {
      await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), sel);
      await sleep(450);
      r = await rectOf(sel);
    }
    if (r.top < 45 || r.bottom > TAB_TOP) throw new Error(`tap: ${sel} 不在可点击区域 (${r.top}-${r.bottom}, tabTop=${TAB_TOP})`);
  }
  const x = Math.round(meta.screenX + r.x * SX);
  const y = Math.round(meta.screenY + r.y * SY);
  adb('shell', 'input', 'tap', String(x), String(y));
  log(`  tap ${label || sel} @ (${x}, ${y})`);
  await sleep(180);
}

async function shot(name) {
  await sleep(250);
  const remote = `/sdcard/es-shot.png`;
  adb('shell', 'screencap', '-p', remote);
  const local = path.join(SHOTS, name);
  adb('pull', remote, local);
  adb('shell', 'rm', '-f', remote);
  const b = fs.readFileSync(local);
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  log(`  shot ${name}: ${w}x${h} ${b.length} bytes`);
  if (w !== 1080 || h !== 2400) throw new Error('截图尺寸异常: ' + w + 'x' + h);
  return { name, w, h, bytes: b.length };
}

const state = () => page.evaluate(() => ({
  view: window.__examSprint.getView(),
  courses: window.__examSprint.getCourses(),
  demoTagVisible: !document.getElementById('demoTag').hidden,
  demoTagText: document.getElementById('demoTag').textContent,
  ring: document.getElementById('ringValue').textContent,
  statDone: document.getElementById('statDone').textContent,
  statTotal: document.getElementById('statTotal').textContent,
  statCourses: document.getElementById('statCourses').textContent,
  sheetOpen: document.getElementById('sheet').classList.contains('show'),
  activeTab: (document.querySelector('.tab.active') || {}).textContent,
  detailTitle: (document.querySelector('.detail-title') || {}).textContent || '',
  detailPercent: (document.querySelector('#view-detail .metric-v') || {}).textContent || '',
  examName: (document.querySelector('.exam-name') || {}).textContent || '',
  targetNum: (document.querySelector('.target-num') || {}).textContent || '',
}));

function check(cond, label) {
  if (!cond) throw new Error('CHECK FAILED: ' + label);
  log('  PASS', label);
}

// ---------- 注入合成演示数据 ----------
await page.evaluate(() => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); });
await page.evaluate((data) => {
  window.__examSprint.setDemoMode(true);
  window.__examSprint.setCourses(data);
  window.__examSprint.showView('home');
  document.getElementById('view-home').scrollTop = 0;
}, DEMO);
await sleep(1800);

let s = await state();
log('injected state:', JSON.stringify({ view: s.view, ring: s.ring, statDone: s.statDone, statTotal: s.statTotal, statCourses: s.statCourses, demoTagVisible: s.demoTagVisible, demoTagText: s.demoTagText, examName: s.examName }));
check(s.demoTagVisible && s.demoTagText === '演示数据', '首页显示「演示数据」标记');
check(s.ring.replace(/\s/g, '') === '33%' && s.statDone === '12' && s.statTotal === '36' && s.statCourses === '4', '总复习进度 12/36 = 33%');
check(s.examName === '高等数学', '最近考试为高等数学');
check(s.targetNum.includes('6'), '每日目标 = ceil(24/4) = 6 个/天');

// ---------- 开始录屏（模拟器原生 screenrecord） ----------
const VIDEO_REMOTE = '/sdcard/examsprint-demo.mp4';
adb('shell', 'rm', '-f', VIDEO_REMOTE);
const recorder = spawn(ADB, ['-s', SERIAL, 'shell', 'screenrecord', '--size', '720x1600', '--bit-rate', '6000000', '--time-limit', '90', VIDEO_REMOTE], { stdio: 'ignore' });
await sleep(2200);
const shots = [];
try {
  // 1) 首页
  await sleep(900);
  shots.push(await shot('01-home.png'));

  // 2) 课程列表：真实点击底部「课程」tab
  await tap('.tab[data-view="courses"]', '底部导航：课程');
  await sleep(1300);
  s = await state();
  check(s.view === 'courses' && s.demoTagVisible, '切换到课程列表，演示标记保留');
  shots.push(await shot('02-courses.png'));

  // 3) 知识点详情：点击第一门课程卡片
  await tap('#courseList .course-item', '课程卡片：高等数学');
  await sleep(1400);
  s = await state();
  check(s.view === 'detail' && s.detailTitle === '高等数学', '进入高等数学知识点详情');
  check(s.detailPercent === '42%', '详情完成度 5/12 = 42%');
  shots.push(await shot('03-detail.png'));

  // 4) 勾选一个知识点：点击「多元函数微分学」
  await tap('#knowledgeList .knowledge-item[data-toggle="5"]', '勾选：多元函数微分学');
  await sleep(1200);
  s = await state();
  check(s.detailPercent === '50%', '勾选后详情完成度变为 6/12 = 50%');
  const completed = s.courses.find((c) => c.id === 'demo-calc').knowledgePoints[5].completed;
  check(completed === true, '知识点状态已持久化');

  // 5) 打开添加课程底部弹层
  await tap('#fabAdd', '底部 + 按钮');
  await sleep(1400);
  s = await state();
  check(s.sheetOpen === true, '添加课程底部弹层已打开');
  shots.push(await shot('04-add-course-sheet.png'));
  await sleep(900);
  await tap('#sheetCancel', '取消');
  await sleep(1100);
  s = await state();
  check(s.sheetOpen === false, '弹层已关闭');

  // 6) 回到首页查看进度环更新
  await tap('.tab[data-view="home"]', '底部导航：首页');
  await sleep(1700);
  s = await state();
  check(s.ring.replace(/\s/g, '') === '36%' && s.statDone === '13', '首页进度环更新为 13/36 = 36%');
  await sleep(900);

  // 7) 我的页
  await tap('.tab[data-view="me"]', '底部导航：我的');
  await sleep(1500);
  s = await state();
  check(s.view === 'me' && s.demoTagVisible, '进入我的页');
  shots.push(await shot('05-me.png'));
  await sleep(1300);
} finally {
  // 结束录屏并保存 MP4
  try { adb('shell', 'pkill -INT screenrecord'); } catch { /* 可能已经退出 */ }
  await Promise.race([
    new Promise((r) => recorder.once('exit', r)),
    new Promise((r) => setTimeout(r, 8000)),
  ]);
  if (recorder.exitCode === null) recorder.kill();
  await sleep(2000);
  const videoLocal = path.join(SHOTS, 'examsprint-demo.mp4');
  adb('pull', VIDEO_REMOTE, videoLocal);
  const size = fs.statSync(videoLocal).size;
  log(`videodone: ${videoLocal} ${size} bytes`);
  // 停止后回到首页，方便继续在模拟器中查看
  await page.evaluate(() => { window.__examSprint.showView('home'); document.getElementById('view-home').scrollTop = 0; });
  await browser.disconnect();
}

log('DONE', JSON.stringify(shots));
