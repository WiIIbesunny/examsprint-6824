import puppeteer from 'puppeteer-core';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const CHROME = process.env.CHROME_PATH || path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe');
const root = path.resolve(import.meta.dirname, '..');
const url = pathToFileURL(path.join(root, 'index.html')).href;

const results = [];
const check = (name, cond, detail = '') => { results.push({ name, ok: !!cond, detail }); };

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(url, { waitUntil: 'load' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const txt = sel => page.$eval(sel, el => el.textContent.trim());
const daysFromNow = n => { const d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };

// 1. 初始空状态
check('empty ring 0%', (await txt('#ringValue')) === '0%', await txt('#ringValue'));
check('empty home shows blank card', (await page.$('#nextExamCard .blank-card')) !== null);

// 2. 通过 UI 添加课程
await page.click('#fabAdd'); await sleep(450);
check('sheet opens', await page.$eval('#sheet', el => el.classList.contains('show')));
await page.type('#courseName', '高等数学');
await page.$eval('#examDate', (el, v) => { el.value = v; el.dispatchEvent(new Event('input', {bubbles:true})); }, daysFromNow(6));
await page.select('#priority', 'high');
await page.type('#knowledgePoints', '极限与连续\n导数与微分\n不定积分\n定积分\n微分方程\n级数');
await page.click('#saveCourseBtn'); await sleep(500);
let cs = await page.evaluate(() => window.__examSprint.getCourses());
check('course added via UI', cs.length === 1 && cs[0].name === '高等数学' && cs[0].knowledgePoints.length === 6 && cs[0].priority === 'high', JSON.stringify(cs[0] && cs[0].knowledgePoints.length));
check('sheet closed after save', !(await page.$eval('#sheet', el => el.classList.contains('show'))));

// 3. 每日目标 = ceil(6/6)=1
check('daily target 1/day', (await txt('#targetCard')).includes('1个知识点 / 天'), await txt('#targetCard'));
check('countdown pill 还有 6 天', (await txt('#countdownPill')) === '还有 6 天', await txt('#countdownPill'));

// 4. 再添加两门：空名称校验、无知识点校验
await page.click('#fabAdd'); await sleep(400);
await page.click('#saveCourseBtn'); await sleep(200);
check('name required', (await page.$eval('#sheet', el => el.classList.contains('show'))));
await page.type('#courseName', '大学英语');
await page.click('#saveCourseBtn'); await sleep(200);
check('date required', (await txt('#toast')).includes('考试日期'), await txt('#toast'));
await page.$eval('#examDate', (el, v) => { el.value = v; }, daysFromNow(9));
await page.click('#saveCourseBtn'); await sleep(200);
check('knowledge required', (await txt('#toast')).includes('至少添加一个知识点'), await txt('#toast'));
await page.type('#knowledgePoints', '听力理解\n阅读理解\n翻译\n写作');
await page.select('#priority', 'medium');
await page.click('#saveCourseBtn'); await sleep(400);

await page.click('#fabAdd'); await sleep(400);
await page.type('#courseName', '线性代数');
await page.$eval('#examDate', (el, v) => { el.value = v; }, daysFromNow(12));
await page.type('#knowledgePoints', '行列式\n矩阵\n向量组\n线性方程组\n特征值');
await page.select('#priority', 'low');
await page.click('#saveCourseBtn'); await sleep(400);
cs = await page.evaluate(() => window.__examSprint.getCourses());
check('3 courses', cs.length === 3, 'n=' + cs.length);

// 5. 刷新后持久化
await page.reload({ waitUntil: 'load' }); await sleep(300);
cs = await page.evaluate(() => window.__examSprint.getCourses());
check('persisted after reload', cs.length === 3, 'n=' + cs.length);
check('nearest exam is 高等数学', (await txt('#heroSub')).includes('高等数学'), await txt('#heroSub'));

// 6. 进入详情并勾选知识点
await page.evaluate(() => window.__examSprint.showView('detail')); await sleep(450);
check('detail shows 高等数学', (await txt('.detail-title')) === '高等数学', await txt('.detail-title'));
const rows = await page.$$('.knowledge-item');
check('detail 6 rows', rows.length === 6, 'n=' + rows.length);
await page.evaluate(() => document.querySelectorAll('.knowledge-item')[0].click()); await sleep(150);
await page.evaluate(() => document.querySelectorAll('.knowledge-item')[1].click()); await sleep(150);
await page.evaluate(() => document.querySelectorAll('.knowledge-item')[2].click()); await sleep(450);
cs = await page.evaluate(() => window.__examSprint.getCourses());
const math = cs.find(c => c.name === '高等数学');
check('3 checked persisted', math.knowledgePoints.filter(p => p.completed).length === 3);
check('detail metric 50%', (await page.$$eval('.metric-v', els => els[0].textContent)) === '50%');
check('ring shows overall 3/15 = 20%', (await txt('#ringValue')) === '20%', await txt('#ringValue'));
check('hero done=3 of 15', (await txt('#statDone')) === '3' && (await txt('#statTotal')) === '15', (await txt('#statDone')) + '/' + (await txt('#statTotal')));
// 每日目标 = ceil(12/6)=2
check('daily target 2/day', (await txt('#targetCard')).includes('2个知识点 / 天'), await txt('#targetCard'));

// 7. 取消勾选
await page.evaluate(() => document.querySelectorAll('.knowledge-item')[2].click()); await sleep(200);
cs = await page.evaluate(() => window.__examSprint.getCourses());
check('uncheck works', cs.find(c => c.name === '高等数学').knowledgePoints.filter(p => p.completed).length === 2);
await page.evaluate(() => document.querySelectorAll('.knowledge-item')[2].click()); await sleep(200);

// 8. 重置 / 全部完成
await page.click('[data-action="all-done"]'); await sleep(250);
cs = await page.evaluate(() => window.__examSprint.getCourses());
check('all-done', cs.find(c => c.name === '高等数学').knowledgePoints.every(p => p.completed));
check('ring shows overall 6/15 = 40%', (await txt('#ringValue')) === '40%', await txt('#ringValue'));
await page.click('[data-action="all-todo"]'); await sleep(250);
cs = await page.evaluate(() => window.__examSprint.getCourses());
check('all-todo', cs.find(c => c.name === '高等数学').knowledgePoints.every(p => !p.completed));
// 恢复 3 个勾选
for (const i of [0,1,2]) { await page.evaluate(i => document.querySelectorAll('.knowledge-item')[i].click(), i); await sleep(120); }

// 9. 编辑课程：改名 + 追加知识点，保留已完成状态
await page.click('[data-action="edit"]'); await sleep(450);
check('edit prefills', (await page.$eval('#courseName', el => el.value)) === '高等数学' && (await page.$eval('#knowledgePoints', el => el.value)).split('\n').length === 6);
check('edit prefills date', (await page.$eval('#examDate', el => el.value)) === daysFromNow(6));
await page.$eval('#knowledgePoints', el => { el.value = el.value + '\n无穷级数'; });
await page.click('#saveCourseBtn'); await sleep(450);
cs = await page.evaluate(() => window.__examSprint.getCourses());
const m2 = cs.find(c => c.name === '高等数学');
check('edit keeps done flags on same text', m2.knowledgePoints.length === 7 && m2.knowledgePoints.slice(0,3).every(p => p.completed) && m2.knowledgePoints[3].completed === false);
check('edit did not duplicate course', cs.length === 3, 'n=' + cs.length);
check('hero total now 16', (await txt('#statTotal')) === '16', await txt('#statTotal'));

// 10. 课程列表排序切换
await page.evaluate(() => window.__examSprint.showView('courses')); await sleep(350);
let names = await page.$$eval('#courseList .ci-name', els => els.map(e => e.textContent));
check('exam sort order', JSON.stringify(names) === JSON.stringify(['高等数学','大学英语','线性代数']), names.join(','));
await page.click('#sortBtn'); await sleep(200);
names = await page.$$eval('#courseList .ci-name', els => els.map(e => e.textContent));
check('priority sort order', JSON.stringify(names) === JSON.stringify(['高等数学','大学英语','线性代数']), names.join(','));
await page.click('#sortBtn'); await sleep(200);
names = await page.$$eval('#courseList .ci-name', els => els.map(e => e.textContent));
check('progress sort order', names[0] === '高等数学', names.join(','));
await page.click('#sortBtn'); await sleep(200);
check('sort cycles back', (await txt('#sortBtn')) === '按考试排序');

// 11. 从列表点课程跳转详情
await page.evaluate(() => document.querySelectorAll('#courseList .course-item')[1].click()); await sleep(400);
check('tap list opens detail view', (await page.evaluate(() => window.__examSprint.getView())) === 'detail' && (await txt('.detail-title')) === '大学英语', await txt('.detail-title'));

// 12. 删除（取消后保留，确认后删除）
page.once('dialog', d => d.dismiss());
await page.click('[data-action="delete"]'); await sleep(300);
cs = await page.evaluate(() => window.__examSprint.getCourses());
check('delete cancel keeps course', cs.length === 3);
page.once('dialog', d => d.accept());
await page.click('[data-action="delete"]'); await sleep(300);
cs = await page.evaluate(() => window.__examSprint.getCourses());
check('delete confirm removes', cs.length === 2 && !cs.some(c => c.name === '大学英语'), cs.map(c => c.name).join(','));
check('auto selects next course', (await txt('.detail-title')) === '高等数学', await txt('.detail-title'));

// 13. 导出
await page.evaluate(() => window.__examSprint.showView('me')); await sleep(350);
const client = await page.createCDPSession();
await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: path.join(root, 'dist', 'test-download'), eventsEnabled: true });
await page.click('#exportBtn'); await sleep(900);
const dl = fs.readdirSync(path.join(root, 'dist', 'test-download')).filter(f => f.endsWith('.json'));
let exported = null;
if (dl.length) exported = JSON.parse(fs.readFileSync(path.join(root, 'dist', 'test-download', dl[0]), 'utf8'));
check('export produces valid JSON file', !!exported && exported.courses.length === 2 && exported.app === 'ExamSprint', dl.join(','));

// 14. 导入（覆盖）
const tmpImport = path.join(root, 'dist', 'test-import.json');
fs.writeFileSync(tmpImport, JSON.stringify({ courses: [
  { id: 'x1', name: '数据结构', examDate: daysFromNow(3), priority: 'high', knowledgePoints: [{ text: '链表', completed: true }, { text: '树', completed: false }, { text: '图', completed: false }] },
  { id: 'x2', name: '操作系统', examDate: daysFromNow(1), priority: 'medium', knowledgePoints: [{ text: '进程', completed: false }] }
] }));
page.once('dialog', d => d.accept());
const input = await page.$('#importFile');
await input.uploadFile(tmpImport); await sleep(700);
cs = await page.evaluate(() => window.__examSprint.getCourses());
check('import replaces data', cs.length === 2 && cs[0].name === '数据结构' && cs[0].knowledgePoints[0].completed === true, cs.map(c => c.name).join(','));
check('nearest exam now 操作系统 (tomorrow)', (await txt('#countdownPill')) === '明天考试', await txt('#countdownPill'));
check('daily target ceil(3/1)=3', (await txt('#targetCard')).includes('3个知识点 / 天'), await txt('#targetCard'));
// 导入非法文件
const bad = path.join(root, 'dist', 'test-bad.json');
fs.writeFileSync(bad, '{not json');
await (await page.$('#importFile')).uploadFile(bad); await sleep(500);
check('bad json toasted', (await txt('#toast')).includes('解析失败'), await txt('#toast'));
cs = await page.evaluate(() => window.__examSprint.getCourses());
check('bad import leaves data intact', cs.length === 2);

// 15. 清空
page.once('dialog', d => d.accept());
await page.click('#clearBtn'); await sleep(300);
cs = await page.evaluate(() => window.__examSprint.getCourses());
check('clear all', cs.length === 0);
check('ring back to 0%', (await txt('#ringValue')) === '0%', await txt('#ringValue'));

// 16. 非法存储数据容错
await page.evaluate(() => localStorage.setItem('examsprint_courses', '{broken'));
await page.reload({ waitUntil: 'load' }); await sleep(300);
check('corrupt storage falls back to empty', (await page.evaluate(() => window.__examSprint.getCourses().length)) === 0);

// 17. 横向溢出检查（各视图）
await page.evaluate(() => {
  const d = n => { const t = new Date(); t.setHours(0,0,0,0); t.setDate(t.getDate() + n); return t.getFullYear() + '-' + String(t.getMonth()+1).padStart(2,'0') + '-' + String(t.getDate()).padStart(2,'0'); };
  window.__examSprint.setCourses([
    { id: 'a', name: '高等数学', examDate: d(6), priority: 'high', knowledgePoints: [{text:'极限与连续',completed:true},{text:'导数与微分',completed:true},{text:'不定积分',completed:true},{text:'定积分',completed:false},{text:'微分方程',completed:false},{text:'级数',completed:false},{text:'一个非常非常长的知识点名称用来测试在小屏幕上是否会自动换行而不是把容器撑破导致横向滚动条出现',completed:false}] },
    { id: 'b', name: '大学英语', examDate: d(9), priority: 'medium', knowledgePoints: [{text:'听力',completed:true},{text:'阅读',completed:false},{text:'翻译',completed:false},{text:'写作',completed:false}] },
    { id: 'c', name: '线性代数', examDate: d(12), priority: 'low', knowledgePoints: [{text:'行列式',completed:false},{text:'矩阵',completed:false},{text:'向量组',completed:false},{text:'线性方程组',completed:false},{text:'特征值',completed:false}] }
  ]);
});
for (const v of ['home','courses','detail','me']) {
  await page.evaluate(v => window.__examSprint.showView(v), v); await sleep(500);
  const w = await page.$eval('#view-' + v, el => ({ sw: el.scrollWidth, cw: el.clientWidth }));
  check(`no horizontal overflow on ${v}`, w.sw <= w.cw + 1, JSON.stringify(w));
}
check('no console/page errors', errors.length === 0, errors.join(' | ').slice(0, 300));

await browser.close();
const pass = results.filter(r => r.ok).length;
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : '  -> ' + r.detail}`);
console.log(`\n${pass}/${results.length} passed`);
process.exit(pass === results.length ? 0 : 1);
