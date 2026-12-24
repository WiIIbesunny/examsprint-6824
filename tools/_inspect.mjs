import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const b = await puppeteer.connect({browserURL:'http://127.0.0.1:9222', defaultViewport:null});
const pages = await b.pages();
const p = pages.find(x=>x.url().includes('localhost')) || pages[0];
const info = await p.evaluate(() => {
  const app = document.getElementById('app');
  const cs = getComputedStyle(app);
  const cs2 = getComputedStyle(document.body);
  return { ready: document.readyState, vis: document.visibilityState, w: innerWidth, h: innerHeight, dpr: devicePixelRatio,
    bodyText: document.body.innerText.slice(0,120), scripts: [...document.scripts].map(s=>s.src), sheets: [...document.styleSheets].map(s=>{try{return s.href+':'+s.cssRules.length}catch(e){return s.href+':ERR'}}),
    app: {cls: app.className, rect: app.getBoundingClientRect().toJSON(), display: cs.display, opacity: cs.opacity, visibility: cs.visibility, transform: cs.transform, anim: cs.animationName},
    bodyBg: cs2.backgroundColor, htmlBg: getComputedStyle(document.documentElement).backgroundColor,
    view: window.__examSprint && window.__examSprint.getView(), courses: window.__examSprint && window.__examSprint.getCourses().length,
    fonts: document.fonts.status, demo: localStorage.getItem('examsprint_demo_mode') };
});
console.log(JSON.stringify(info, null, 1));
const img = await p.screenshot({type:'png'});
fs.writeFileSync('screenshots/_raw/cdp-now.png', img);
console.log('cdp shot bytes', img.length);
await b.disconnect();
