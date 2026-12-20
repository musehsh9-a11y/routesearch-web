// 高速料金計算 埋め込みウィジェット
// 設置方法:
//   <div data-kosoku-ryokin-widget></div>
//   <script src="https://kosoku-ryokin.com/widget.js" async></script>
// 任意で data-from / data-to に初期値を入れられる（地名 or IC名）。
// 入力中はIC候補（ic-nodes.jsonを一度だけ取得してローカル検索、即時表示）と
// 地名候補（/api/geocode、150msデバウンス後に後から追加）を表示する。
// 日本語入力の変換中（IME）も変換中の文字列でそのまま検索する。
// 変換確定まで待つと、特にiOSではエンターを押すまで候補が出ないため。
(function () {
  "use strict";
  var script = document.currentScript;
  var ORIGIN = "https://kosoku-ryokin.com";
  try {
    if (script && script.src) ORIGIN = new URL(script.src).origin;
  } catch (e) { /* そのまま */ }

  var CSS = [
    ":host{display:block;max-width:420px;font-family:-apple-system,BlinkMacSystemFont,'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif;color:#1e293b}",
    ".box{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:14px;box-sizing:border-box}",
    ".title{font-size:14px;font-weight:800;color:#0f2a52;margin:0 0 10px}",
    "label{display:block;font-size:12px;font-weight:700;color:#475569;margin:8px 0 4px}",
    ".field{position:relative}",
    "input{width:100%;box-sizing:border-box;padding:9px 10px;font-size:16px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#1e293b}",
    "input:focus{outline:2px solid #2563eb;outline-offset:0;border-color:#2563eb}",
    ".suggest{position:absolute;left:0;right:0;top:calc(100% + 4px);z-index:10;background:#fff;border:1px solid #cbd5e1;border-radius:8px;box-shadow:0 8px 24px rgba(15,42,82,.16);overflow:hidden;max-height:264px;overflow-y:auto}",
    ".suggest[hidden]{display:none}",
    ".suggest .item{display:block;width:100%;box-sizing:border-box;margin:0;padding:8px 10px;font-size:14px;font-weight:600;color:#1e293b;background:#fff;border:0;border-radius:0;text-align:left;cursor:pointer}",
    ".suggest .item + .item{border-top:1px solid #f1f5f9}",
    ".suggest .item.active{background:#eff6ff}",
    ".suggest .sub{display:block;font-size:11px;font-weight:400;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    "button.calc{width:100%;margin-top:12px;padding:10px;font-size:15px;font-weight:800;color:#fff;background:#2563eb;border:0;border-radius:8px;cursor:pointer}",
    "button.calc:disabled{background:#93c5fd;cursor:default}",
    ".result{margin-top:12px;border-top:1px solid #e2e8f0;padding-top:10px;font-size:14px}",
    ".route{font-size:12px;color:#64748b;margin-bottom:6px}",
    ".row{display:flex;justify-content:space-between;padding:3px 0}",
    ".row b{font-variant-numeric:tabular-nums}",
    ".etc{color:#2563eb}",
    ".error{margin-top:10px;font-size:13px;color:#b91c1c}",
    ".cand{margin-top:8px;font-size:13px}",
    ".cand button{width:auto;margin:4px 4px 0 0;padding:5px 10px;font-size:13px;font-weight:600;color:#2563eb;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;cursor:pointer}",
    ".foot{margin-top:10px;font-size:11px;color:#94a3b8;text-align:right}",
    ".foot a{color:#2563eb;text-decoration:none;font-weight:700}",
  ].join("");

  function yen(v) {
    return v == null ? "—" : v.toLocaleString("ja-JP") + "円";
  }

  function api(path) {
    return fetch(ORIGIN + path, { headers: { accept: "application/json" } }).then(
      function (res) {
        return res.json().catch(function () { return null; }).then(function (data) {
          return { status: res.status, data: data };
        });
      }
    );
  }

  var COORD_RE = /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/;

  // 地名を緯度経度に変換する。見つからなければ null。
  function geocode(q) {
    if (COORD_RE.test(q)) return Promise.resolve(q);
    return api("/api/geocode?q=" + encodeURIComponent(q)).then(function (r) {
      var places = r.data && r.data.places;
      if (!places || places.length === 0) return null;
      return places[0].lat + "," + places[0].lon;
    });
  }

  // まずIC名として料金APIに投げ、ICが見つからなければ地名検索→緯度経度で再試行する。
  function fare(from, to) {
    var qs = function (f, t) {
      return "/api/fare?format=simple&from=" + encodeURIComponent(f) +
        "&to=" + encodeURIComponent(t);
    };
    return api(qs(from, to)).then(function (r) {
      if (r.status === 200) return r;
      var code = r.data && r.data.error && r.data.error.code;
      if (code !== "ic_not_found") return r;
      // どちらが見つからなかったかは分からないので、両方地名として解決してみる
      return Promise.all([geocode(from), geocode(to)]).then(function (coords) {
        if (!coords[0] && !coords[1]) return r;
        return api(qs(coords[0] || from, coords[1] || to));
      });
    });
  }

  // ---------- 予測検索 ----------
  // IC候補はic-nodes.json（2,074件）を一度だけ取得してローカルで絞り込む。
  // 取得は入力欄にフォーカスした時点で始める（使われない設置先ページに
  // ダウンロードとリクエストを発生させないため）。取得に失敗した場合は
  // 従来のIC名検索API（/api/nodes）にフォールバックする。
  var icNodes = null;        // 取得済みIC一覧。未取得は null
  var icNodesPromise = null; // 取得中のPromise（複数ウィジェット・入力欄で共有）
  var icLoadFailedAt = 0;    // 取得失敗時刻。失敗直後は再試行しない

  function loadIcNodes() {
    if (icNodes) return Promise.resolve(true);
    if (Date.now() - icLoadFailedAt < 60000) return Promise.resolve(false);
    if (!icNodesPromise) {
      icNodesPromise = fetch(ORIGIN + "/ic-nodes.json", {
        headers: { accept: "application/json" },
      })
        .then(function (res) {
          if (!res.ok) throw new Error("ic-nodes " + res.status);
          return res.json();
        })
        .then(function (rows) {
          icNodes = rows
            .filter(function (r) { return r[1] && r[4] != null && r[5] != null; })
            .map(function (r, i) {
              return {
                label: r[1] + "IC",
                name: r[1],
                yomi: r[6] || "",
                sub: r[2] || "",
                coord: r[4] + "," + r[5],
                order: i,
              };
            });
          return true;
        })
        .catch(function () {
          icNodesPromise = null;
          icLoadFailedAt = Date.now(); // 60秒は再試行せずAPIフォールバックを使う
          return false;
        });
    }
    return icNodesPromise;
  }

  // カタカナ→ひらがな（読み仮名との照合用）
  function toHiragana(s) {
    // ぢ/づ・じ/ずの表記差も吸収する（例: おぢや・あづみの）
    return s.replace(/[ァ-ヶ]/g, function (c) {
      return String.fromCharCode(c.charCodeAt(0) - 0x60);
    }).replace(/ぢ/g, "じ").replace(/づ/g, "ず");
  }

  // ローカルIC検索。完全一致→前方一致→部分一致、同じ順位では短い名前を先に。
  // ひらがな・カタカナ入力は読み仮名（yomi）と照合する。
  function localIcSuggest(q) {
    var key = q.replace(/(IC|ＩＣ)$/i, "");
    if (!key) return [];
    var kana = toHiragana(key).replace(/いしー$/, "");
    var hits = [];
    for (var i = 0; i < icNodes.length; i++) {
      var n = icNodes[i];
      var yomi = n.yomi ? toHiragana(n.yomi) : "";
      var rank = n.name === key || yomi === kana ? 0
        : n.name.indexOf(key) === 0 || yomi.indexOf(kana) === 0 ? 1
        : n.name.indexOf(key) >= 0 || yomi.indexOf(kana) >= 0 ? 2
        : -1;
      if (rank >= 0) hits.push({ rank: rank, node: n });
    }
    hits.sort(function (a, b) {
      return a.rank - b.rank ||
        a.node.name.length - b.node.name.length ||
        a.node.order - b.node.order;
    });
    return hits.slice(0, 5).map(function (h) { return h.node; });
  }

  // ic-nodes.jsonが取れないときのフォールバック（従来のIC名検索API）。
  function apiIcSuggest(q) {
    return api("/api/nodes?q=" + encodeURIComponent(q))
      .then(function (r) {
        var nodes = (r.data && r.data.nodes) || [];
        return nodes.slice(0, 5).map(function (n) {
          return {
            label: n.name + "IC",
            sub: n.route_name || "",
            coord: n.lat + "," + n.lon,
          };
        });
      })
      .catch(function () { return []; });
  }

  // 地名候補（Nominatim経由）。IC候補を先に表示し、返ってきたら後から足す。
  function placeSuggest(q) {
    return api("/api/geocode?q=" + encodeURIComponent(q))
      .then(function (r) {
        var rows = (r.data && r.data.places) || [];
        return rows.slice(0, 5).map(function (p) {
          return {
            label: p.name,
            sub: p.display || "",
            coord: p.lat + "," + p.lon,
          };
        });
      })
      .catch(function () { return []; });
  }

  function mount(el) {
    if (el.getAttribute("data-kosoku-mounted")) return;
    el.setAttribute("data-kosoku-mounted", "1");
    var root = el.attachShadow ? el.attachShadow({ mode: "open" }) : el;
    var style = document.createElement("style");
    style.textContent = CSS;
    root.appendChild(style);

    var box = document.createElement("div");
    box.className = "box";
    box.innerHTML =
      '<p class="title">高速料金を計算</p>' +
      '<label>出発地（地名・IC名）</label>' +
      '<div class="field"><input type="text" class="from" placeholder="例: 東京駅" autocomplete="off">' +
      '<div class="suggest" role="listbox" hidden></div></div>' +
      '<label>目的地（地名・IC名）</label>' +
      '<div class="field"><input type="text" class="to" placeholder="例: 大阪駅" autocomplete="off">' +
      '<div class="suggest" role="listbox" hidden></div></div>' +
      '<button type="button" class="calc">計算する</button>' +
      '<div class="out" aria-live="polite"></div>' +
      '<div class="foot">powered by <a href="' + ORIGIN + '/" target="_blank" rel="noopener">高速料金計算</a></div>';
    root.appendChild(box);

    var button = box.querySelector(".calc");
    var out = box.querySelector(".out");

    // 入力欄ごとの状態。候補を選んだら座標を保持し、計算時は再検索しない。
    function makeField(input, dropdown) {
      var field = {
        input: input,
        dropdown: dropdown,
        coord: null,      // 選択済み候補の "lat,lon"
        label: null,      // その候補の表示名
        items: [],        // 表示中の候補（IC＋地名を統合したもの）
        icItems: [],
        placeItems: [],
        active: -1,
        timer: null,      // 地名候補のデバウンス
        icTimer: null,    // APIフォールバック時のデバウンス
        seq: 0,
        composing: false, // IME変換中かどうか（compositionstart/endで追跡）
        compositionEndedAt: 0, // 直近の変換確定時刻（確定Enterの誤判定防止）
      };

      field.close = function () {
        field.seq++; // 取得中の候補が後から表示されないようにする
        clearTimeout(field.timer);
        clearTimeout(field.icTimer);
        dropdown.hidden = true;
        dropdown.innerHTML = "";
        field.items = [];
        field.icItems = [];
        field.placeItems = [];
        field.active = -1;
      };

      field.select = function (item) {
        input.value = item.label;
        field.coord = item.coord;
        field.label = item.label;
        field.close();
      };

      field.value = function () {
        // 候補を選んだあと手で書き換えていたら座標は使わない
        if (field.coord && input.value.trim() === field.label) return field.coord;
        return input.value.trim();
      };

      function render() {
        // IC候補を先に、地名候補を後に並べる。同名でも路線・住所が違えば両方出す。
        var seen = {};
        field.items = field.icItems.concat(field.placeItems).filter(function (c) {
          var key = c.label + "|" + (c.sub || "");
          if (seen[key]) return false;
          seen[key] = 1;
          return true;
        }).slice(0, 8);
        if (field.active >= field.items.length) field.active = -1;
        dropdown.innerHTML = "";
        field.items.forEach(function (item, i) {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "item" + (i === field.active ? " active" : "");
          b.setAttribute("role", "option");
          var main = document.createElement("span");
          main.textContent = item.label;
          b.appendChild(main);
          if (item.sub) {
            var sub = document.createElement("span");
            sub.className = "sub";
            sub.textContent = item.sub;
            b.appendChild(sub);
          }
          // blurより先に拾う
          b.addEventListener("mousedown", function (e) {
            e.preventDefault();
            field.select(item);
          });
          b.addEventListener("mouseenter", function () {
            field.active = i;
            render();
          });
          dropdown.appendChild(b);
        });
        dropdown.hidden = field.items.length === 0;
      }

      // 入力のたびにIC候補を即時表示し、地名候補は150ms後に取得して後から足す。
      function search() {
        var q = input.value.trim();
        if (q.length < 1 || COORD_RE.test(q)) {
          field.close();
          return;
        }
        // 候補を選んだ直後（変換中にタップした場合のcompositionend等）に
        // 同じ文字列で検索し直して候補を開き直さない
        if (field.coord && q === field.label) {
          field.close();
          return;
        }
        var seq = ++field.seq;
        clearTimeout(field.timer);
        clearTimeout(field.icTimer);
        field.placeItems = [];
        field.active = -1;
        if (icNodes) {
          field.icItems = localIcSuggest(q);
          render();
        } else {
          // IC一覧がまだ無ければ取得し、届いた時点で（入力が同じなら）表示する
          field.icItems = [];
          render();
          loadIcNodes().then(function (ok) {
            if (seq !== field.seq || input.value.trim() !== q) return;
            if (ok) {
              field.icItems = localIcSuggest(q);
              render();
            } else {
              // フォールバックAPIは連打しないよう50msだけ待つ
              field.icTimer = setTimeout(function () {
                apiIcSuggest(q).then(function (items) {
                  if (seq !== field.seq || input.value.trim() !== q) return;
                  field.icItems = items;
                  render();
                });
              }, 50);
            }
          });
        }
        if (q.length >= 2) {
          field.timer = setTimeout(function () {
            placeSuggest(q).then(function (items) {
              // 古い検索結果・入力が変わっていたら捨てる
              if (seq !== field.seq || input.value.trim() !== q) return;
              field.placeItems = items;
              render();
            });
          }, 150);
        }
      }

      // フォーカスした時点でIC一覧の取得を始めておく
      input.addEventListener("focus", function () { loadIcNodes(); });
      // IME変換中も変換中の文字列で検索する（確定を待たない）。
      // IC候補はローカル検索で即時、地名候補は150msデバウンスで後追い。
      input.addEventListener("input", search);
      input.addEventListener("compositionstart", function () {
        field.composing = true;
      });
      input.addEventListener("compositionend", function () {
        field.composing = false;
        field.compositionEndedAt = Date.now();
        search(); // 確定した文字列でも検索し直す
      });
      input.addEventListener("keydown", function (e) {
        // 変換中のキー操作はIME側のもの（候補選択・変換確定など）。
        // keyCode 229は変換中を示す旧来の値で、isComposingが
        // 立たない環境（iOS Safari等）への保険。
        if (e.isComposing || e.keyCode === 229 || field.composing) return;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          if (dropdown.hidden || field.items.length === 0) return;
          e.preventDefault();
          var n = field.items.length;
          field.active = e.key === "ArrowDown"
            ? (field.active + 1) % n
            : (field.active - 1 + n) % n;
          render();
        } else if (e.key === "Enter") {
          // compositionendがkeydownより先に来る環境では、変換確定の
          // Enterがここに届く。確定直後のEnterは計算・選択に使わない。
          if (Date.now() - field.compositionEndedAt < 50) return;
          if (!dropdown.hidden && field.active >= 0) {
            e.preventDefault();
            field.select(field.items[field.active]);
          } else {
            field.close();
            calc();
          }
        } else if (e.key === "Escape") {
          field.close();
        }
      });
      input.addEventListener("blur", function () {
        // 候補クリック（mousedown）より後に閉じる
        setTimeout(field.close, 150);
      });

      return field;
    }

    var fields = box.querySelectorAll(".field");
    var fromField = makeField(
      fields[0].querySelector("input"), fields[0].querySelector(".suggest"));
    var toField = makeField(
      fields[1].querySelector("input"), fields[1].querySelector(".suggest"));
    fromField.input.value = el.getAttribute("data-from") || "";
    toField.input.value = el.getAttribute("data-to") || "";

    function showError(message, candidates, side) {
      out.innerHTML = "";
      var p = document.createElement("div");
      p.className = "error";
      p.textContent = message;
      out.appendChild(p);
      if (candidates && candidates.length) {
        var wrap = document.createElement("div");
        wrap.className = "cand";
        candidates.forEach(function (c) {
          var b = document.createElement("button");
          b.type = "button";
          b.textContent = c.name + "IC（" + (c.route_name || "") + "）";
          b.addEventListener("click", function () {
            // 座標で指定すれば同名ICでも一意に決まる
            var field = side === "from" ? fromField : toField;
            field.select({
              label: c.name + "IC",
              coord: c.lat + "," + c.lon,
            });
            calc();
          });
          wrap.appendChild(b);
        });
        out.appendChild(wrap);
      }
    }

    function calc() {
      var from = fromField.value();
      var to = toField.value();
      if (!from || !to) {
        showError("出発地と目的地を入力してください");
        return;
      }
      button.disabled = true;
      button.textContent = "計算中…";
      fare(from, to)
        .then(function (r) {
          if (r.status !== 200 || !r.data) {
            var err = (r.data && r.data.error) || {};
            var side = err.message && err.message.indexOf(fromField.input.value.trim()) >= 0
              ? "from" : "to";
            showError(err.message || "料金を計算できませんでした", err.candidates, side);
            return;
          }
          var d = r.data;
          out.innerHTML =
            '<div class="result">' +
            '<div class="route">' + d.from.ic.name + "IC → " + d.to.ic.name + "IC" +
            (d.distance_km != null ? "・" + d.distance_km + "km" : "") + "</div>" +
            '<div class="row"><span>通常料金</span><b>' + yen(d.toll.normal) + "</b></div>" +
            '<div class="row etc"><span>ETC料金</span><b>' + yen(d.toll.etc) + "</b></div>" +
            '<div class="row"><span>深夜割引</span><b>' + yen(d.toll.midnight) + "</b></div>" +
            "</div>";
        })
        .catch(function () {
          showError("通信に失敗しました。時間をおいて再度お試しください");
        })
        .then(function () {
          button.disabled = false;
          button.textContent = "計算する";
        });
    }

    button.addEventListener("click", calc);
  }

  function init() {
    var els = document.querySelectorAll("[data-kosoku-ryokin-widget]");
    if (els.length === 0 && script && script.parentNode) {
      var div = document.createElement("div");
      div.setAttribute("data-kosoku-ryokin-widget", "");
      script.parentNode.insertBefore(div, script.nextSibling);
      els = [div];
    }
    Array.prototype.forEach.call(els, mount);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
