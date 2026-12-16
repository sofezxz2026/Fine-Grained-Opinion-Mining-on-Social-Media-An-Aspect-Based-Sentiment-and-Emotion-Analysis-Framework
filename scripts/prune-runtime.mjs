import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const nm = path.join(root, 'node_modules');

if (!fs.existsSync(nm)) {
  process.exit(0);
}

function rmSafe(target) {
  try {
    if (fs.existsSync(target)) {
      fs.rmSync(target, { recursive: true, force: true });
    }
  } catch {
    // Ignore read-only or missing entries during prune
  }
}

// 1. Keep only the current platform & architecture native ONNX Runtime binary
const ortNapiDir = path.join(nm, 'onnxruntime-node', 'bin', 'napi-v6');
if (fs.existsSync(ortNapiDir)) {
  const keepPlatform = process.platform;
  const keepArch = process.arch;
  for (const plat of fs.readdirSync(ortNapiDir)) {
    const platDir = path.join(ortNapiDir, plat);
    if (plat !== keepPlatform) {
      rmSafe(platDir);
      continue;
    }
    if (fs.statSync(platDir).isDirectory()) {
      for (const arch of fs.readdirSync(platDir)) {
        if (arch !== keepArch) {
          rmSafe(path.join(platDir, arch));
        }
      }
    }
  }
}

// 2. Remove unused browser WASM ONNX runtime (Node server uses onnxruntime-node)
rmSafe(path.join(nm, 'onnxruntime-web'));

// 3. Remove unused sharp native libvips binaries (NLP pipelines do not process images)
//    and replace sharp entrypoints with lazy-error stubs so ESM/CJS imports resolve cleanly.
rmSafe(path.join(nm, '@img'));
const sharpDir = path.join(nm, 'sharp');
if (fs.existsSync(sharpDir)) {
  rmSafe(path.join(sharpDir, 'src'));
  rmSafe(path.join(sharpDir, 'install'));
  const sharpDistDir = path.join(sharpDir, 'dist');
  if (fs.existsSync(sharpDistDir)) {
    for (const f of fs.readdirSync(sharpDistDir)) {
      if (!f.endsWith('.d.ts') && !f.endsWith('.d.mts') && !f.endsWith('.d.cts')) {
        rmSafe(path.join(sharpDistDir, f));
      }
    }
    fs.writeFileSync(
      path.join(sharpDistDir, 'index.cjs'),
      "function sharp() { throw new Error('sharp is disabled in production NLP runtime'); }\nmodule.exports = sharp;\n",
      'utf8'
    );
    fs.writeFileSync(
      path.join(sharpDistDir, 'index.mjs'),
      "export default function sharp() { throw new Error('sharp is disabled in production NLP runtime'); }\n",
      'utf8'
    );
  }
}

// 4. Remove unused natural corpus/DB transitive dependencies (BrillPOSTagger/Tokenizer/Stemmer don't use them)
for (const pkg of [
  'wordnet-db',
  'mongoose',
  'mongodb',
  'bson',
  'pg',
  'pg-pool',
  'pg-protocol',
  'pg-types',
  'pg-int8',
  'pgpass',
  'memjs',
  'redis',
  '@redis',
]) {
  rmSafe(path.join(nm, pkg));
}

// 5. Remove unused UMD/CJS icon builds & unused declaration variants from lucide-react (Vite uses dist/esm)
rmSafe(path.join(nm, 'lucide-react', 'dist', 'umd'));
rmSafe(path.join(nm, 'lucide-react', 'dist', 'cjs'));
for (const file of [
  path.join(nm, 'lucide-react', 'dynamic.d.ts'),
  path.join(nm, 'lucide-react', 'dynamicIconImports.d.ts'),
  path.join(nm, 'lucide-react', 'dist', 'lucide-react.prefixed.d.ts'),
  path.join(nm, 'lucide-react', 'dist', 'lucide-react.suffixed.d.ts'),
]) {
  rmSafe(file);
}

// 5b. Remove unused prebuilt UMD/minified bundle folder in gsap (Vite uses ESM root modules)
rmSafe(path.join(nm, 'gsap', 'dist'));

// 6. Remove unused browser bundles & source directory inside @huggingface/transformers
const hfDir = path.join(nm, '@huggingface', 'transformers');
if (fs.existsSync(hfDir)) {
  rmSafe(path.join(hfDir, 'src'));
  const hfDist = path.join(hfDir, 'dist');
  if (fs.existsSync(hfDist)) {
    for (const file of fs.readdirSync(hfDist)) {
      if (
        file.startsWith('transformers.web') ||
        file.startsWith('ort-wasm') ||
        file === 'transformers.js' ||
        file === 'transformers.min.js'
      ) {
        rmSafe(path.join(hfDist, file));
      }
    }
  }
}

// 7. Strip *.map source maps inside node_modules to shrink package footprint
function stripSourceMaps(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      stripSourceMaps(full);
    } else if (entry.name.endsWith('.map')) {
      rmSafe(full);
    }
  }
}
stripSourceMaps(nm);
