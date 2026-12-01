import fs from 'node:fs';
import path from 'node:path';

const htmlPath = path.resolve('dist-single/index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

const startMarker = '<script type="module" crossorigin>';
const endMarker = '</script>';
const startIdx = html.indexOf(startMarker);
if (startIdx === -1) {
  throw new Error('Expected inlined module script tag in dist-single/index.html');
}
const codeStart = startIdx + startMarker.length;
const codeEnd = html.indexOf(endMarker, codeStart);
if (codeEnd === -1) {
  throw new Error('Expected closing </script> tag in dist-single/index.html');
}

const scriptCode = html.slice(codeStart, codeEnd);
const withoutModuleScript = html.slice(0, startIdx) + html.slice(codeEnd + endMarker.length);

const bodyCloseIdx = withoutModuleScript.lastIndexOf('</body>');
if (bodyCloseIdx === -1) {
  throw new Error('Expected </body> tag in dist-single/index.html');
}

// Use string slicing (never String.replace, which expands $& / $$ in JS!)
const finalHtml =
  withoutModuleScript.slice(0, bodyCloseIdx) +
  `  <script>\n${scriptCode}\n  </script>\n` +
  withoutModuleScript.slice(bodyCloseIdx);

fs.writeFileSync(htmlPath, finalHtml, 'utf8');
fs.copyFileSync(htmlPath, path.resolve('ApexClimb3D.html'));
console.log('Patched ApexClimb3D.html cleanly:', (finalHtml.length / 1024).toFixed(1), 'KB');
