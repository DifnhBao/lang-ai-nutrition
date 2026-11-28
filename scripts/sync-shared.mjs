import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SOURCE_DIR = path.join(ROOT_DIR, 'packages', 'shared', 'src');

const GENERATED_HEADER =
  '// GENERATED FROM packages/shared/src — DO NOT EDIT DIRECTLY. Run: npm run sync\n';

/**
 * Danh sách đích cần đồng bộ từ packages/shared/src.
 * - stripTsExt: true cho Metro (Expo React Native) để bỏ đuôi `.ts` ở import/export tương đối.
 * - stripTsExt: false cho Deno (Supabase Edge Functions) vì Deno yêu cầu rõ đuôi `.ts`.
 */
const TARGETS = [
  {
    name: 'mobile',
    dir: path.join(ROOT_DIR, 'apps', 'mobile', 'src', 'shared'),
    stripTsExt: true,
  },
  {
    name: 'supabase-functions',
    dir: path.join(ROOT_DIR, 'supabase', 'functions', '_shared', 'contracts'),
    stripTsExt: false,
  },
];

function collectFilesRecursive(baseDir, currentDir = baseDir) {
  if (!fs.existsSync(currentDir)) {
    return [];
  }
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(baseDir, fullPath));
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, fullPath).split(path.sep).join('/');
      results.push(rel);
    }
  }
  return results.sort();
}

function normalizeNewlines(content) {
  return content.replace(/\r\n/g, '\n');
}

function transformSource(rawContent, { stripTsExt }) {
  let body = normalizeNewlines(rawContent);
  if (stripTsExt) {
    // Chỉ bỏ đuôi .ts trên đường dẫn import/export tương đối ('./...' hoặc '../...')
    body = body.replace(
      /(\bfrom\s+['"])(\.\.?\/[^'"]+)\.ts(['"])/g,
      '$1$2$3',
    );
  }
  return GENERATED_HEADER + body;
}

function removeEmptyDirs(dir, rootStop) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      removeEmptyDirs(path.join(dir, entry.name), rootStop);
    }
  }
  if (dir !== rootStop && fs.readdirSync(dir).length === 0) {
    fs.rmdirSync(dir);
  }
}

function run() {
  const isCheck = process.argv.includes('--check');

  if (!fs.existsSync(SOURCE_DIR)) {
    console.error(`[sync-shared] Source directory not found: ${SOURCE_DIR}`);
    process.exit(1);
  }

  const sourceFiles = collectFilesRecursive(SOURCE_DIR).filter((f) =>
    f.endsWith('.ts'),
  );
  const sourceSet = new Set(sourceFiles);

  let hasErrors = false;
  let totalWritten = 0;
  let totalRemoved = 0;

  for (const target of TARGETS) {
    const existingTargetFiles = collectFilesRecursive(target.dir);
    const existingSet = new Set(existingTargetFiles);

    // 1. Kiểm tra hoặc ghi các file từ nguồn
    for (const relPath of sourceFiles) {
      const srcPath = path.join(SOURCE_DIR, relPath);
      const dstPath = path.join(target.dir, relPath);
      const expected = transformSource(fs.readFileSync(srcPath, 'utf8'), target);

      if (isCheck) {
        if (!fs.existsSync(dstPath)) {
          console.error(`[sync:check] MISSING (${target.name}): ${relPath}`);
          hasErrors = true;
          continue;
        }
        const actual = normalizeNewlines(fs.readFileSync(dstPath, 'utf8'));
        if (actual !== expected) {
          console.error(`[sync:check] DRIFT (${target.name}): ${relPath}`);
          hasErrors = true;
        }
      } else {
        fs.mkdirSync(path.dirname(dstPath), { recursive: true });
        const actual = fs.existsSync(dstPath)
          ? normalizeNewlines(fs.readFileSync(dstPath, 'utf8'))
          : null;
        if (actual !== expected) {
          fs.writeFileSync(dstPath, expected, 'utf8');
          totalWritten++;
        }
      }
    }

    // 2. Kiểm tra hoặc xóa file mồ côi ở đích
    for (const relPath of existingSet) {
      if (!sourceSet.has(relPath)) {
        const dstPath = path.join(target.dir, relPath);
        if (isCheck) {
          console.error(`[sync:check] ORPHAN (${target.name}): ${relPath}`);
          hasErrors = true;
        } else {
          fs.unlinkSync(dstPath);
          totalRemoved++;
        }
      }
    }

    if (!isCheck) {
      removeEmptyDirs(target.dir, target.dir);
    }
  }

  if (isCheck) {
    if (hasErrors) {
      console.error(
        '\n[sync:check] FAILED — Run `npm run sync` to update generated shared files.',
      );
      process.exit(1);
    }
    console.log(
      `[sync:check] OK — ${sourceFiles.length} file(s) in sync across ${TARGETS.length} targets.`,
    );
    return;
  }

  console.log(
    `[sync] Done — ${sourceFiles.length} source file(s), ${totalWritten} written, ${totalRemoved} removed.`,
  );
}

run();
