import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { performance } from 'node:perf_hooks';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';

const folder = path.resolve('public/assets/default-dictionaries');
const require = createRequire(import.meta.url);
const selectedEngine = process.env.BENCHMARK_ENGINE ?? 'both';
const selectedSizes = (process.env.BENCHMARK_SIZES ?? '1000,5000,10000,50000')
  .split(',')
  .map(value => Number(value.trim()))
  .filter(value => Number.isInteger(value) && value > 0);
const skipCold = process.env.BENCHMARK_SKIP_COLD === '1';

if (!['both', 'quick', 'detailed'].includes(selectedEngine)) {
  throw new Error(`BENCHMARK_ENGINE must be "both", "quick", or "detailed"; received "${selectedEngine}".`);
}
if (selectedSizes.length === 0) {
  throw new Error('BENCHMARK_SIZES must contain at least one positive integer.');
}

function load(file) {
  const built = buildSync({ entryPoints: [path.resolve(file)], bundle: true, platform: 'node', format: 'cjs', write: false });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', built.outputFiles[0].text)(require, module, module.exports);
  return module.exports;
}

const records = name => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(folder, `${name}.json.gz`))));
const dictionary = (name, key = 'chinese', value = 'vietnamese') =>
  Object.fromEntries(records(name).map(row => [row[key], row[value]]));

function digest(value) {
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 16);
}

function measure(run) {
  const heapBefore = process.memoryUsage().heapUsed;
  const started = performance.now();
  const output = run();
  return {
    ms: Number((performance.now() - started).toFixed(2)),
    heapDeltaMiB: Number(((process.memoryUsage().heapUsed - heapBefore) / 1024 / 1024).toFixed(2)),
    outputChars: output.length,
    sha256: digest(output),
  };
}

const loadStarted = performance.now();
const namesMainMap = dictionary('names_main_store');
const names = records('names_store');
const vietphrase = dictionary('vietphrase_store');
const phienAmMap = dictionary('phien_am_store');
const luatNhanMap = dictionary('luat_nhan_store', 'pattern', 'translation');
const pronounsMap = dictionary('pronouns_store');
const ignoredPhrases = records('ignored_phrases_store').map(row => row.phrase);
const dictionaryLoadMs = performance.now() - loadStarted;
const heapAfterLoadMiB = process.memoryUsage().heapUsed / 1024 / 1024;

const { quickTranslateOneMeaningForBatch } = load('src/utils/quickTranslatorPort.ts');
const { convertText } = load('src/utils/translatorEngine.ts');
const options = { namesMainMap, phienAmMap, luatNhanMap, pronounsMap, ignoredPhrases, prioritizedName: true, collectSegments: false };
const detailedOptions = { namesMainMap, customPhienAm: phienAmMap, customLuatNhan: luatNhanMap, customPronouns: pronounsMap, customIgnored: ignoredPhrases, prioritizeNames: true, style: 'neutral' };
const seed = '罗彬缓缓睁眼。嘴里粘稠苦臭，水泥封鼻似的，难以呼吸。这里究竟是什么地方？\n';
const sourceAt = size => seed.repeat(Math.ceil(size / seed.length)).slice(0, size);
const includesEngine = engine => selectedEngine === 'both' || selectedEngine === engine;
const runEngines = source => ({
  ...(includesEngine('quick') ? { quick: measure(() => quickTranslateOneMeaningForBatch(source, names, vietphrase, options)) } : {}),
  ...(includesEngine('detailed') ? { detailed: measure(() => convertText(source, names, vietphrase, detailedOptions).fullText) } : {}),
});

const coldSource = sourceAt(1000);
const cold = skipCold ? null : runEngines(coldSource);
if (skipCold) runEngines(coldSource);
const warm = selectedSizes.map(chars => {
  const source = sourceAt(chars);
  return {
    chars,
    ...runEngines(source),
  };
});

console.log(JSON.stringify({
  node: process.version,
  selection: { engine: selectedEngine, sizes: selectedSizes, skipCold },
  dictionaries: { loadMs: Number(dictionaryLoadMs.toFixed(2)), heapAfterLoadMiB: Number(heapAfterLoadMiB.toFixed(2)), vietphrase: Object.keys(vietphrase).length, namesMain: Object.keys(namesMainMap).length, names: names.length },
  cold,
  warm,
  finalHeapMiB: Number((process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)),
}, null, 2));
