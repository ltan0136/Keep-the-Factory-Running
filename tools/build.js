'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html')
  .replace('href="assets/kingfisher.png"', () => {
    const mark = fs.readFileSync(path.join(root, 'assets', 'kingfisher.png'));
    return `href="data:image/png;base64,${mark.toString('base64')}"`;
  })
  .replace(
    /<link rel="stylesheet" href="ui\/style\.css"\s*\/?>/,
    () => '<style>\n' + read('ui/style.css') + '\n</style>',
  )
  .replace(
    /<script src="((?:ui|src)\/[\w-]+\.js)"><\/script>/g,
    (_, f) => '<script>\n' + read(f).replaceAll('</script', '<\\/script') + '\n</script>',
  );
if (/<script src=|<link rel="stylesheet"|href="assets\//.test(html)) throw new Error('存在未内嵌资源');
module.exports = html;
if (require.main === module) {
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(root, 'dist', 'Keep-the-Factory-Running.html'), html);
  console.log('dist/Keep-the-Factory-Running.html');
}
