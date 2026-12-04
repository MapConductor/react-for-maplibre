import { getVersion, getWorkerUrl, setWorkerUrl } from 'maplibre-gl';

// maplibre-gl の Web Worker は、本体と同じバージョンでなければならない。両者は
// タイルを解析した結果（ラベル配置用の配列など）を maplibre 内部の形式でやりとり
// しており、その形式はマイナーバージョンでも予告なく変わる。6.17 の worker と 6.20
// の本体を組み合わせると、マーカーを 1 つ置いただけで
// `Cannot read properties of undefined (reading '_mult')` で描画が止まる。
//
// 本体と同じ worker は、利用者が入れた maplibre-gl パッケージの中にある
// （dist/maplibre-gl-worker.mjs。6.13 以降は依存のない 1 ファイル）。ただ maplibre
// 自身はその URL を自分の `import.meta.url` から組み立てるので、バンドラを通すと
// バンドル先（Rspack なら file:// パス、Vite なら事前バンドル先）を指し、worker の
// 実ファイルはどこにも出力されない。しかも失敗しても例外は飛ばず、タイル要求が
// 1 件も出ないまま止まる。
//
// そこで、バンドラが実ファイルを出力する `new URL(<文字列リテラル>, import.meta.url)`
// の形で、インストール済みの worker を指す候補を 2 つ用意し、実際に読める方を使う。
//
//   1. パッケージ名で直接指す。本番ビルドでは、バンドラがパッケージを解決して
//      worker を出力する。Vite の開発サーバーでは、本パッケージが事前バンドルされて
//      パスが解決されないので読めない。
//   2. 同梱の、worker を import するだけのファイル。開発サーバーは配信時に中の
//      import を書き換えるので読める。本番ビルドでは中身がそのまま出力されて import
//      が解決されないので、isWorkerScript で除外する。
//
// どちらも読めないときに限り、本パッケージのビルド時に束ねた worker を使う。こちら
// はバージョンが固定なので、利用者の maplibre-gl と違えば警告を出す。
//
// 利用者が setMapLibreWorkerUrl で URL を設定済みなら、どれも使わない。
//
// なお worker のコードを Blob URL 化して渡す方法は maplibre v6 では動かない
// （worker 自体はエラーなく起動するが、タイル要求が 1 件も出ない）。実ファイルとして
// 配信する必要がある。

declare const __BUNDLED_MAPLIBRE_VERSION__: string;

/** 1. パッケージ名で指した、インストール済みの worker。 */
function installedWorkerUrl(): string {
  return new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url)
    .href;
}

/** 2. インストール済みの worker を import するだけの同梱ファイル。 */
function installedWorkerStubUrl(): string {
  return new URL('./generated/installed-worker.mjs', import.meta.url).href;
}

/** 3. 本パッケージのビルド時に束ねた worker。 */
function bundledWorkerUrl(): string {
  return new URL('./generated/maplibre-worker.mjs', import.meta.url).href;
}

/**
 * その URL が、worker としてそのまま読める JavaScript を返すか。
 *
 * 開発サーバーは存在しないパスにも index.html を 200 で返すことがあるので、
 * Content-Type まで見る。中身に `'maplibre-gl/...` のような未解決の import が
 * 残っていれば、ブラウザには解決できないので、読めないものとして扱う。
 */
export async function isWorkerScript(
  url: string,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const response = await fetchImpl(url);
    const type = response.headers.get('content-type') ?? '';
    if (!response.ok || !/javascript|ecmascript/i.test(type)) {
      await response.body?.cancel();
      return false;
    }
    const text = await response.text();
    return !/["']maplibre-gl\//.test(text);
  } catch {
    return false;
  }
}

/** 候補を順に試し、最初に読めた URL を返す。 */
export async function pickWorkerUrl(
  candidates: readonly (() => string)[],
  isReadable: (url: string) => Promise<boolean> = isWorkerScript,
): Promise<string | null> {
  for (const candidate of candidates) {
    let url: string;
    try {
      url = candidate();
    } catch {
      continue;
    }
    if (await isReadable(url)) return url;
  }
  return null;
}

let ready: Promise<void> | null = null;

/**
 * 本体と同じバージョンの worker を登録する。初回のみ実行される。
 *
 * maplibre は最初の地図を作った時点でワーカープールを立ち上げるので、地図を
 * 作る前に、この Promise を待つこと。
 */
export function ensureMapLibreWorker(): Promise<void> {
  ready ??= register();
  return ready;
}

async function register(): Promise<void> {
  if (getWorkerUrl()) return;
  const installed = await pickWorkerUrl([
    installedWorkerUrl,
    installedWorkerStubUrl,
  ]);
  // 待っているあいだに利用者が設定した URL は上書きしない。
  if (getWorkerUrl()) return;
  if (installed) {
    setWorkerUrl(installed);
    return;
  }
  setWorkerUrl(bundledWorkerUrl());
  const version = getVersion();
  if (version !== __BUNDLED_MAPLIBRE_VERSION__) {
    console.warn(
      `[MapConductor] Could not load the worker of maplibre-gl ${version}; `
        + `using the bundled ${__BUNDLED_MAPLIBRE_VERSION__} worker instead. `
        + 'A worker of another version can stop the map from drawing. '
        + 'Pass the URL of maplibre-gl/dist/maplibre-gl-worker.mjs to '
        + 'setMapLibreWorkerUrl() before the first map is created.',
    );
  }
}
