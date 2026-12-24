// 同步 Web 资源到 dist/（Capacitor webDir）
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
const files = ['index.html', 'styles.css', 'app.js'];

fs.mkdirSync(dist, { recursive: true });
for (const f of files) fs.copyFileSync(path.join(root, f), path.join(dist, f));
// 清理测试遗留的临时文件
for (const f of fs.readdirSync(dist)) {
  if (f.startsWith('test-')) fs.rmSync(path.join(dist, f), { recursive: true, force: true });
}
console.log('synced to dist:', files.join(', '));
