// RouteSearch 事前計算シャードのコーデック（形式 v1）
//
// 全ペア事前計算の結果を起点ごとのバイナリシャードに詰め、Worker は
// R2 から range 読みしてレコードをデコードするだけにするための形式。
// すべてリトルエンディアン。車種順は VEHICLE_CLASSES
// （light, ordinary, medium, large, extra_large。ordinary = index 1）。
//
// meta.bin:
//   magic "RSPM" (4B), version u16=1
//   dataVersion: u16 byteLen + utf8
//   文字列表: u32 count、各 u16 byteLen + utf8（count < 65536）
//   nodeCount u32、各ノード: idStr u16, nameStr u16, routeStr u16,
//     routeNameStr u16, companyStr u16, kindStr u16, lat f32, lon f32
//     （null は NaN）。ノード順は入力順（M:nodes 順）で、この index が
//     シャードの起点/宛先/passed のノード番号になる。
//
// shard/<originIndex>.bin:
//   magic "RSPS", version u16=1, originIndex u32, destCount u32,
//   dataVersion u16len + utf8
//   オフセット表: destCount × u32（シャード先頭からの絶対オフセット）
//   レコード（宛先 index 順に destCount 件）: 車種 5 件分を順に:
//     flag u8: 0 = 無回答 → reasonCode u8（下記 REASON コード。
//       255 = その他 → 続けて u8 len + utf8 で reason 全文）
//     flag = 1 回答あり: source u8（0=published, 1=flat, 2=computed）、
//       fares n/e/m/h 各 u16（10 円単位、0xFFFF = null）、
//       distance u16（0.1km 単位、0xFFFF = null）、routeMode u8:
//       0 = passed/breakdown は同レコード ordinary 車種のものと同一
//           （ordinary 自身は常に 1。ordinary が無回答のとき他車種は 0 不可）
//       1 = 自前: passedCount u16、passed ノード index u16×count、
//           breakdownCount u8、各行: routeIdStr u16, routeNameStr u16,
//           companyStr u16, km u16（0.1km 単位）, fareShare u16（10 円単位）
//
// 無回答 reason コード:
//   0=no_route_in_graph, 1=no_data, 2=etc_only_endpoint,
//   3=entry_not_allowed: ${fromId}, 4=exit_not_allowed: ${toId},
//   5=entry_direction_not_allowed: ${fromId},
//   6=exit_direction_not_allowed: ${toId},
//   7=unknown_node: ${未知側ID}, 255=その他（全文保存）

// routesearch api/src/shard.ts のコピー（読み取り専用に使用。形式が変わったら再コピー）
type FareSet = { normal: number | null; etc: number | null; midnight: number | null; holiday: number | null };

const META_MAGIC = "RSPM";
const SHARD_MAGIC = "RSPS";
const FORMAT_VERSION = 1;
const NULL_U16 = 0xffff;
const ORDINARY_INDEX = 1;
const CLASS_COUNT = 5;

const SOURCE_CODES = { published: 0, flat: 1, computed: 2 } as const;
const SOURCE_NAMES = ["published", "flat", "computed"] as const;

export interface NodeMetaLike {
  id: string;
  name: string;
  route: string;
  route_name: string;
  company: string;
  kind: string;
  lat?: number | null;
  lon?: number | null;
}

export interface PrecomputeNode {
  id: string;
  name: string;
  route: string;
  route_name: string;
  company: string;
  kind: string;
  lat: number | null;
  lon: number | null;
}

export interface PrecomputeMeta {
  dataVersion: string;
  strings: string[];
  stringIndex: Map<string, number>;
  nodes: PrecomputeNode[];
  nodeIndex: Map<string, number>;
}

/** FareResponse["breakdown"] と同形（fare.ts への循環 import を避けるためここで定義） */
export interface BreakdownRow {
  route_id: string;
  route_name: string;
  company_id: string;
  km: number;
  fare_share: number;
}

export type ClassResult =
  | {
      ok: true;
      source: "published" | "flat" | "computed";
      fares: FareSet;
      distance_km: number | null;
      passed: { node_id: string; name: string }[];
      breakdown: BreakdownRow[];
    }
  | { ok: false; reason: string };

export interface DecodedShardHeader {
  dataVersion: string;
  originIndex: number;
  destCount: number;
  offsets: Uint32Array;
  headerBytes: number;
}

export function shardKey(dataVersion: string, originIndex: number): string {
  return `precompute/${dataVersion}/shard/${originIndex}.bin`;
}

export function metaKey(dataVersion: string): string {
  return `precompute/${dataVersion}/meta.bin`;
}

// ---------------------------------------------------------------------------
// バイト列の読み書き
// ---------------------------------------------------------------------------

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

class Writer {
  private buf = new Uint8Array(1024);
  private view = new DataView(this.buf.buffer);
  length = 0;

  private ensure(n: number): void {
    if (this.length + n <= this.buf.length) return;
    let cap = this.buf.length;
    while (this.length + n > cap) cap *= 2;
    const next = new Uint8Array(cap);
    next.set(this.buf.subarray(0, this.length));
    this.buf = next;
    this.view = new DataView(next.buffer);
  }

  u8(v: number): void {
    this.ensure(1);
    this.buf[this.length++] = v;
  }

  u16(v: number): void {
    this.ensure(2);
    this.view.setUint16(this.length, v, true);
    this.length += 2;
  }

  u32(v: number): void {
    this.ensure(4);
    this.view.setUint32(this.length, v, true);
    this.length += 4;
  }

  f32(v: number): void {
    this.ensure(4);
    this.view.setFloat32(this.length, v, true);
    this.length += 4;
  }

  bytes(b: Uint8Array): void {
    this.ensure(b.length);
    this.buf.set(b, this.length);
    this.length += b.length;
  }

  ascii(s: string): void {
    for (let i = 0; i < s.length; i++) this.u8(s.charCodeAt(i));
  }

  /** u16 byteLen + utf8 */
  str16(s: string): void {
    const b = textEncoder.encode(s);
    if (b.length > 0xffff) {
      throw new Error(`shard: string too long for u16 length: ${b.length} bytes: ${s}`);
    }
    this.u16(b.length);
    this.bytes(b);
  }

  finish(): Uint8Array {
    return this.buf.slice(0, this.length);
  }
}

class Reader {
  private view: DataView;
  pos: number;

  constructor(
    private buf: Uint8Array,
    offset = 0,
  ) {
    this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    this.pos = offset;
  }

  private need(n: number): void {
    if (this.pos + n > this.buf.length) {
      throw new Error(
        `shard: unexpected end of buffer at ${this.pos} (need ${n} bytes, length ${this.buf.length})`,
      );
    }
  }

  u8(): number {
    this.need(1);
    return this.buf[this.pos++];
  }

  u16(): number {
    this.need(2);
    const v = this.view.getUint16(this.pos, true);
    this.pos += 2;
    return v;
  }

  u32(): number {
    this.need(4);
    const v = this.view.getUint32(this.pos, true);
    this.pos += 4;
    return v;
  }

  f32(): number {
    this.need(4);
    const v = this.view.getFloat32(this.pos, true);
    this.pos += 4;
    return v;
  }

  ascii(n: number): string {
    this.need(n);
    let s = "";
    for (let i = 0; i < n; i++) s += String.fromCharCode(this.buf[this.pos++]);
    return s;
  }

  utf8(n: number): string {
    this.need(n);
    const s = textDecoder.decode(this.buf.subarray(this.pos, this.pos + n));
    this.pos += n;
    return s;
  }

  /** u16 byteLen + utf8 */
  str16(): string {
    return this.utf8(this.u16());
  }
}

function checkMagicAndVersion(r: Reader, magic: string): void {
  const got = r.ascii(4);
  if (got !== magic) {
    throw new Error(`shard: bad magic: expected ${magic}, got ${JSON.stringify(got)}`);
  }
  const version = r.u16();
  if (version !== FORMAT_VERSION) {
    throw new Error(`shard: unsupported version: ${version} (expected ${FORMAT_VERSION})`);
  }
}

// ---------------------------------------------------------------------------
// meta
// ---------------------------------------------------------------------------

/**
 * 文字列表とノード表を構築する。breakdown の route_id / route_name /
 * company_id 文字列はノード表に無いものもあるため extraStrings で渡すこと
 * （encodeShard は文字列表に無い文字列で throw する）。
 */
export function buildMeta(
  dataVersion: string,
  nodes: NodeMetaLike[],
  extraStrings?: Iterable<string>,
): PrecomputeMeta {
  const strings: string[] = [];
  const stringIndex = new Map<string, number>();
  const addString = (s: string): void => {
    if (!stringIndex.has(s)) {
      stringIndex.set(s, strings.length);
      strings.push(s);
    }
  };
  const outNodes: PrecomputeNode[] = nodes.map((n) => {
    addString(n.id);
    addString(n.name);
    addString(n.route);
    addString(n.route_name);
    addString(n.company);
    addString(n.kind);
    return {
      id: n.id,
      name: n.name,
      route: n.route,
      route_name: n.route_name,
      company: n.company,
      kind: n.kind,
      lat: n.lat ?? null,
      lon: n.lon ?? null,
    };
  });
  if (extraStrings) {
    for (const s of extraStrings) addString(s);
  }
  if (strings.length >= 65536) {
    throw new Error(`shard: string table too large: ${strings.length} entries (must be < 65536)`);
  }
  const nodeIndex = new Map<string, number>();
  outNodes.forEach((n, i) => {
    if (!nodeIndex.has(n.id)) nodeIndex.set(n.id, i);
  });
  return { dataVersion, strings, stringIndex, nodes: outNodes, nodeIndex };
}

function stringIdx(meta: PrecomputeMeta, s: string): number {
  const i = meta.stringIndex.get(s);
  if (i === undefined) {
    throw new Error(`shard: string not in string table: ${JSON.stringify(s)}`);
  }
  return i;
}

export function encodeMeta(meta: PrecomputeMeta): Uint8Array {
  if (meta.strings.length >= 65536) {
    throw new Error(
      `shard: string table too large: ${meta.strings.length} entries (must be < 65536)`,
    );
  }
  const w = new Writer();
  w.ascii(META_MAGIC);
  w.u16(FORMAT_VERSION);
  w.str16(meta.dataVersion);
  w.u32(meta.strings.length);
  for (const s of meta.strings) w.str16(s);
  w.u32(meta.nodes.length);
  for (const n of meta.nodes) {
    w.u16(stringIdx(meta, n.id));
    w.u16(stringIdx(meta, n.name));
    w.u16(stringIdx(meta, n.route));
    w.u16(stringIdx(meta, n.route_name));
    w.u16(stringIdx(meta, n.company));
    w.u16(stringIdx(meta, n.kind));
    w.f32(n.lat ?? NaN);
    w.f32(n.lon ?? NaN);
  }
  return w.finish();
}

export function decodeMeta(buf: Uint8Array): PrecomputeMeta {
  const r = new Reader(buf);
  checkMagicAndVersion(r, META_MAGIC);
  const dataVersion = r.str16();
  const stringCount = r.u32();
  if (stringCount >= 65536) {
    throw new Error(`shard: string table too large: ${stringCount} entries (must be < 65536)`);
  }
  const strings: string[] = new Array(stringCount);
  const stringIndex = new Map<string, number>();
  for (let i = 0; i < stringCount; i++) {
    const s = r.str16();
    strings[i] = s;
    if (!stringIndex.has(s)) stringIndex.set(s, i);
  }
  const str = (i: number): string => {
    const s = strings[i];
    if (s === undefined) {
      throw new Error(`shard: string index out of range: ${i} (table size ${stringCount})`);
    }
    return s;
  };
  const nodeCount = r.u32();
  const nodes: PrecomputeNode[] = new Array(nodeCount);
  const nodeIndex = new Map<string, number>();
  for (let i = 0; i < nodeCount; i++) {
    const id = str(r.u16());
    const name = str(r.u16());
    const route = str(r.u16());
    const route_name = str(r.u16());
    const company = str(r.u16());
    const kind = str(r.u16());
    const lat = r.f32();
    const lon = r.f32();
    nodes[i] = {
      id,
      name,
      route,
      route_name,
      company,
      kind,
      lat: Number.isNaN(lat) ? null : lat,
      lon: Number.isNaN(lon) ? null : lon,
    };
    if (!nodeIndex.has(id)) nodeIndex.set(id, i);
  }
  return { dataVersion, strings, stringIndex, nodes, nodeIndex };
}

// ---------------------------------------------------------------------------
// 数値の検証・変換（encode 時 assert）
// ---------------------------------------------------------------------------

/** 料金（円）→ 10 円単位 u16。null は 0xFFFF */
function encodeFare(v: number | null, what: string): number {
  if (v === null) return NULL_U16;
  if (!Number.isInteger(v) || v % 10 !== 0 || v / 10 < 0 || v / 10 >= NULL_U16) {
    throw new Error(
      `shard: ${what} must be a multiple of 10 with 0 <= v/10 < 0xFFFF, got ${v}`,
    );
  }
  return v / 10;
}

/** 距離（km）→ 0.1km 単位 u16。null は 0xFFFF */
function encodeKm(v: number | null, what: string): number {
  if (v === null) return NULL_U16;
  const scaled = Math.round(v * 10);
  if (
    !Number.isFinite(v) ||
    Math.abs(v * 10 - scaled) >= 1e-6 ||
    scaled < 0 ||
    scaled >= NULL_U16
  ) {
    throw new Error(
      `shard: ${what} must be representable in 0.1km units with 0 <= v*10 < 0xFFFF, got ${v}`,
    );
  }
  return scaled;
}

function decodeFare(v: number): number | null {
  return v === NULL_U16 ? null : v * 10;
}

function decodeKm(v: number): number | null {
  return v === NULL_U16 ? null : v / 10;
}

// ---------------------------------------------------------------------------
// 無回答 reason のコード化
// ---------------------------------------------------------------------------

/**
 * reason 文字列をコード化して書く。コード 3〜7 は fromId / toId から
 * デコード側で組み立て直せる形のときだけ使い、一致しなければ 255 で
 * 全文を保存する（ラウンドトリップで reason が変わらないことを優先）。
 * コード 7（unknown_node）の未知側は、デコード側が meta に fromId が
 * あるかどうかで判定する: from が既知なら未知側は to、未知なら from。
 */
function writeReason(
  w: Writer,
  meta: PrecomputeMeta,
  reason: string,
  fromId: string,
  toId: string,
): void {
  const unknownId = meta.nodeIndex.has(fromId) ? toId : fromId;
  let code: number;
  switch (reason) {
    case "no_route_in_graph":
      code = 0;
      break;
    case "no_data":
      code = 1;
      break;
    case "etc_only_endpoint":
      code = 2;
      break;
    default:
      if (reason === `entry_not_allowed: ${fromId}`) code = 3;
      else if (reason === `exit_not_allowed: ${toId}`) code = 4;
      else if (reason === `entry_direction_not_allowed: ${fromId}`) code = 5;
      else if (reason === `exit_direction_not_allowed: ${toId}`) code = 6;
      else if (reason === `unknown_node: ${unknownId}`) code = 7;
      else code = 255;
  }
  w.u8(code);
  if (code === 255) {
    const b = textEncoder.encode(reason);
    if (b.length > 0xff) {
      throw new Error(
        `shard: reason too long for u8 length: ${b.length} bytes: ${JSON.stringify(reason)}`,
      );
    }
    w.u8(b.length);
    w.bytes(b);
  }
}

function readReason(r: Reader, meta: PrecomputeMeta, fromId: string, toId: string): string {
  const code = r.u8();
  switch (code) {
    case 0:
      return "no_route_in_graph";
    case 1:
      return "no_data";
    case 2:
      return "etc_only_endpoint";
    case 3:
      return `entry_not_allowed: ${fromId}`;
    case 4:
      return `exit_not_allowed: ${toId}`;
    case 5:
      return `entry_direction_not_allowed: ${fromId}`;
    case 6:
      return `exit_direction_not_allowed: ${toId}`;
    case 7:
      return `unknown_node: ${meta.nodeIndex.has(fromId) ? toId : fromId}`;
    case 255:
      return r.utf8(r.u8());
    default:
      throw new Error(`shard: unknown reason code: ${code}`);
  }
}

// ---------------------------------------------------------------------------
// シャード encode / decode
// ---------------------------------------------------------------------------

function sameRoute(
  a: Extract<ClassResult, { ok: true }>,
  b: Extract<ClassResult, { ok: true }>,
): boolean {
  if (a.passed.length !== b.passed.length) return false;
  for (let i = 0; i < a.passed.length; i++) {
    if (a.passed[i].node_id !== b.passed[i].node_id) return false;
  }
  if (a.breakdown.length !== b.breakdown.length) return false;
  for (let i = 0; i < a.breakdown.length; i++) {
    const x = a.breakdown[i];
    const y = b.breakdown[i];
    if (
      x.route_id !== y.route_id ||
      x.route_name !== y.route_name ||
      x.company_id !== y.company_id ||
      x.km !== y.km ||
      x.fare_share !== y.fare_share
    ) {
      return false;
    }
  }
  return true;
}

function writeClassResult(
  w: Writer,
  meta: PrecomputeMeta,
  result: ClassResult,
  ordinary: ClassResult,
  classIndex: number,
  fromId: string,
  toId: string,
): void {
  if (!result.ok) {
    w.u8(0);
    writeReason(w, meta, result.reason, fromId, toId);
    return;
  }
  w.u8(1);
  w.u8(SOURCE_CODES[result.source]);
  w.u16(encodeFare(result.fares.normal, "fares.normal"));
  w.u16(encodeFare(result.fares.etc, "fares.etc"));
  w.u16(encodeFare(result.fares.midnight, "fares.midnight"));
  w.u16(encodeFare(result.fares.holiday, "fares.holiday"));
  w.u16(encodeKm(result.distance_km, "distance_km"));

  const shared =
    classIndex !== ORDINARY_INDEX && ordinary.ok && sameRoute(result, ordinary);
  if (shared) {
    w.u8(0);
    return;
  }
  w.u8(1);
  if (result.passed.length > 0xffff) {
    throw new Error(`shard: passed too long: ${result.passed.length} nodes (must be <= 0xFFFF)`);
  }
  w.u16(result.passed.length);
  for (const p of result.passed) {
    const idx = meta.nodeIndex.get(p.node_id);
    if (idx === undefined) {
      throw new Error(`shard: passed node id not in node table: ${JSON.stringify(p.node_id)}`);
    }
    w.u16(idx);
  }
  if (result.breakdown.length > 0xff) {
    throw new Error(
      `shard: breakdown too long: ${result.breakdown.length} rows (must be <= 0xFF)`,
    );
  }
  w.u8(result.breakdown.length);
  for (const row of result.breakdown) {
    w.u16(stringIdx(meta, row.route_id));
    w.u16(stringIdx(meta, row.route_name));
    w.u16(stringIdx(meta, row.company_id));
    w.u16(encodeKm(row.km, "breakdown.km"));
    w.u16(encodeFare(row.fare_share, "breakdown.fare_share"));
  }
}

/**
 * 起点 1 件分のシャードを書く。results[destIndex][classIndex] で、
 * destIndex は meta.nodes の index、classIndex は VEHICLE_CLASSES 順。
 */
export function encodeShard(
  meta: PrecomputeMeta,
  originIndex: number,
  results: ClassResult[][],
): Uint8Array {
  const origin = meta.nodes[originIndex];
  if (!origin) {
    throw new Error(
      `shard: originIndex out of range: ${originIndex} (node count ${meta.nodes.length})`,
    );
  }
  if (results.length > meta.nodes.length) {
    throw new Error(
      `shard: destCount ${results.length} exceeds node count ${meta.nodes.length}`,
    );
  }
  const fromId = origin.id;

  // レコードを先に全部書いてから、ヘッダ＋オフセット表を前置する
  const recordWriters: Writer[] = [];
  const recordLengths: number[] = [];
  for (let destIndex = 0; destIndex < results.length; destIndex++) {
    const classes = results[destIndex];
    if (classes.length !== CLASS_COUNT) {
      throw new Error(
        `shard: results[${destIndex}] must have ${CLASS_COUNT} class results, got ${classes.length}`,
      );
    }
    const toId = meta.nodes[destIndex].id;
    const w = new Writer();
    for (let classIndex = 0; classIndex < CLASS_COUNT; classIndex++) {
      writeClassResult(w, meta, classes[classIndex], classes[ORDINARY_INDEX], classIndex, fromId, toId);
    }
    recordWriters.push(w);
    recordLengths.push(w.length);
  }

  const header = new Writer();
  header.ascii(SHARD_MAGIC);
  header.u16(FORMAT_VERSION);
  header.u32(originIndex);
  header.u32(results.length);
  header.str16(meta.dataVersion);
  const headerBytes = header.length + results.length * 4;

  const w = new Writer();
  w.bytes(header.finish());
  let offset = headerBytes;
  for (const len of recordLengths) {
    w.u32(offset);
    offset += len;
  }
  for (const rw of recordWriters) w.bytes(rw.finish());
  return w.finish();
}

/**
 * シャードヘッダ＋オフセット表を読む。range 読みで先頭だけ読んだ場合にも
 * 使えるよう、buf がオフセット表まで含む前提。不足なら throw。
 */
export function decodeShardHeader(buf: Uint8Array): DecodedShardHeader {
  const r = new Reader(buf);
  checkMagicAndVersion(r, SHARD_MAGIC);
  const originIndex = r.u32();
  const destCount = r.u32();
  const dataVersion = r.str16();
  const offsets = new Uint32Array(destCount);
  for (let i = 0; i < destCount; i++) offsets[i] = r.u32();
  return { dataVersion, originIndex, destCount, offsets, headerBytes: r.pos };
}

/**
 * offset のレコード（車種 5 件分）を復元する。passed の name は
 * meta.nodes[idx].name から引く。
 */
export function decodeRecord(
  meta: PrecomputeMeta,
  buf: Uint8Array,
  offset: number,
  fromId: string,
  toId: string,
): ClassResult[] {
  const r = new Reader(buf, offset);
  const results: (ClassResult | null)[] = new Array(CLASS_COUNT).fill(null);
  // routeMode=0 の車種は ordinary（index 1）より前に来るものもあるため、
  // 全車種を読んでから ordinary の passed/breakdown を複写する
  const sharedClasses: number[] = [];

  for (let classIndex = 0; classIndex < CLASS_COUNT; classIndex++) {
    const flag = r.u8();
    if (flag === 0) {
      results[classIndex] = { ok: false, reason: readReason(r, meta, fromId, toId) };
      continue;
    }
    if (flag !== 1) {
      throw new Error(`shard: unknown record flag: ${flag} (class index ${classIndex})`);
    }
    const sourceCode = r.u8();
    const source = SOURCE_NAMES[sourceCode];
    if (source === undefined) {
      throw new Error(`shard: unknown source code: ${sourceCode} (class index ${classIndex})`);
    }
    const fares: FareSet = {
      normal: decodeFare(r.u16()),
      etc: decodeFare(r.u16()),
      midnight: decodeFare(r.u16()),
      holiday: decodeFare(r.u16()),
    };
    const distance_km = decodeKm(r.u16());
    const routeMode = r.u8();
    if (routeMode === 0) {
      if (classIndex === ORDINARY_INDEX) {
        throw new Error("shard: ordinary class must not use routeMode 0");
      }
      sharedClasses.push(classIndex);
      results[classIndex] = { ok: true, source, fares, distance_km, passed: [], breakdown: [] };
      continue;
    }
    if (routeMode !== 1) {
      throw new Error(`shard: unknown routeMode: ${routeMode} (class index ${classIndex})`);
    }
    const passedCount = r.u16();
    const passed: { node_id: string; name: string }[] = new Array(passedCount);
    for (let i = 0; i < passedCount; i++) {
      const idx = r.u16();
      const node = meta.nodes[idx];
      if (!node) {
        throw new Error(
          `shard: passed node index out of range: ${idx} (node count ${meta.nodes.length})`,
        );
      }
      passed[i] = { node_id: node.id, name: node.name };
    }
    const breakdownCount = r.u8();
    const breakdown: BreakdownRow[] = new Array(breakdownCount);
    for (let i = 0; i < breakdownCount; i++) {
      const routeIdIdx = r.u16();
      const routeNameIdx = r.u16();
      const companyIdx = r.u16();
      const km = decodeKm(r.u16());
      const fareShare = decodeFare(r.u16());
      const route_id = meta.strings[routeIdIdx];
      const route_name = meta.strings[routeNameIdx];
      const company_id = meta.strings[companyIdx];
      if (route_id === undefined || route_name === undefined || company_id === undefined) {
        throw new Error(
          `shard: breakdown string index out of range: ${routeIdIdx}/${routeNameIdx}/${companyIdx} (table size ${meta.strings.length})`,
        );
      }
      if (km === null || fareShare === null) {
        throw new Error(
          `shard: breakdown km/fare_share must not be null sentinel (km=${km}, fare_share=${fareShare})`,
        );
      }
      breakdown[i] = { route_id, route_name, company_id, km, fare_share: fareShare };
    }
    results[classIndex] = { ok: true, source, fares, distance_km, passed, breakdown };
  }

  if (sharedClasses.length > 0) {
    const ordinary = results[ORDINARY_INDEX];
    if (!ordinary || !ordinary.ok) {
      throw new Error("shard: routeMode 0 used but ordinary class has no answer");
    }
    for (const classIndex of sharedClasses) {
      const res = results[classIndex];
      if (res && res.ok) {
        res.passed = ordinary.passed.map((p) => ({ ...p }));
        res.breakdown = ordinary.breakdown.map((row) => ({ ...row }));
      }
    }
  }
  return results as ClassResult[];
}
