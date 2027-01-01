import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const errors = [];
const jsFiles = [];
const ignoreDirs = new Set(['node_modules', '.git', 'atlases', 'fonts', 'data']);

function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    if (ignoreDirs.has(name) || name === 'dump.txt') continue;
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full);
    else if (name.endsWith('.js')) jsFiles.push(full);
  }
}
walk('.');

const exportsByFile = new Map();

for (const file of jsFiles) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (e) {
    errors.push(`[SYNTAX] ${file}: ${e.stderr?.toString().trim() || e.message}`);
  }

  const code = fs.readFileSync(file, 'utf8');
  const exported = new Set();
  for (const m of code.matchAll(/export\s+(?:async\s+)?(?:function|const|class|let|var)\s+([a-zA-Z0-9_]+)/g)) {
    exported.add(m[1]);
  }
  for (const m of code.matchAll(/export\s*\{([^}]+)\}/g)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (name) exported.add(name);
    }
  }
  exportsByFile.set(path.resolve(file), exported);
}

for (const file of jsFiles) {
  const code = fs.readFileSync(file, 'utf8');
  const dir = path.dirname(file);

  for (const m of code.matchAll(/import\s+([^;\n]+|\{[^{}]+\})\s+from\s+['"](\.[^'"]+)['"]/g)) {
    const spec = m[1].trim();
    const relTarget = m[2];
    const absTarget = path.resolve(dir, relTarget);

    if (!fs.existsSync(absTarget)) {
      errors.push(`[IMPORT_PATH] ${file} -> не найден файл "${relTarget}"`);
      continue;
    }

    const targetExports = exportsByFile.get(absTarget);
    const namedMatch = spec.match(/\{([\s\S]*?)\}/);
    if (namedMatch && targetExports) {
      for (const item of namedMatch[1].split(',')) {
        const importedName = item.trim().split(/\s+as\s+/)[0]?.trim();
        if (importedName && !targetExports.has(importedName)) {
          errors.push(`[IMPORT_NAME] ${file}: "${importedName}" не экспортируется из ${relTarget}`);
        }
      }
    }
  }
}

if (fs.existsSync('CONTEXT.md')) {
  const ctx = fs.readFileSync('CONTEXT.md', 'utf8');
  for (const file of jsFiles) {
    const base = path.basename(file);
    if (!ctx.includes(base)) {
      errors.push(`[CONTEXT] Файл "${file}" не упомянут в CONTEXT.md`);
    }
  }
}

if (fs.existsSync('data/config.json')) {
  try {
    const cfg = JSON.parse(fs.readFileSync('data/config.json', 'utf8'));
    for (const key of ['world', 'physics', 'spawn', 'combat', 'entities', 'attackPatterns']) {
      if (!cfg[key] || typeof cfg[key] !== 'object') {
        errors.push(`[CONFIG] В data/config.json отсутствует секция "${key}"`);
      }
    }
  } catch (e) {
    errors.push(`[CONFIG] Ошибка парсинга data/config.json: ${e.message}`);
  }
}

if (errors.length) {
  console.error('❌ Проверка проекта провалена:\n' + errors.map(e => '  - ' + e).join('\n'));
  process.exit(1);
}

console.log(`✅ OK: проверено ${jsFiles.length} JS-модулей (синтаксис, импорты/экспорты, CONTEXT.md, config.json)`);
