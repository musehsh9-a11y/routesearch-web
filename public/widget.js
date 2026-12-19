// 高速料金計算 埋め込みウィジェット
// 設置方法:
//   <div data-kosoku-ryokin-widget></div>
//   <script src="https://kosoku-ryokin.com/widget.js" async></script>
// 任意で data-from / data-to に初期値を入れられる（地名 or IC名）。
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
    "input{width:100%;box-sizing:border-box;padding:9px 10px;font-size:16px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#1e293b}",
    "input:focus{outline:2px solid #2563eb;outline-offset:0;border-color:#2563eb}",
    "button{width:100%;margin-top:12px;padding:10px;font-size:15px;font-weight:800;color:#fff;background:#2563eb;border:0;border-radius:8px;cursor:pointer}",
    "button:disabled{background:#93c5fd;cursor:default}",
    ".result{margin-top:12px;border-top:1px solid #e2e8f0;padding-top:10px;font-size:14px}",
    ".route{font-size:12px;color:#64748b;margin-bottom:6px}",
    ".row{display:flex;justify-content:space-between;padding:3px 0}",
    ".row b{font-variant-numeric:tabular-nums}",
    ".etc{color:#2563eb}",
    ".error{margin-top:10px;font-size:13px;color:#b91c1c}",
    ".cand{margin-top:8px;font-size:13px}",
    ".cand button{width:auto;margin:4px 4px 0 0;padding:5px 10px;font-size:13px;font-weight:600;color:#2563eb;background:#eff6ff;border:1px solid #bfdbfe}",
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

  // 地名を緯度経度に変換する。見つからなければ null。
  function geocode(q) {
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
      '<label>出発地（地名・IC名）<input type="text" class="from" placeholder="例: 東京駅"></label>' +
      '<label>目的地（地名・IC名）<input type="text" class="to" placeholder="例: 大阪駅"></label>' +
      '<button type="button" class="calc">計算する</button>' +
      '<div class="out" aria-live="polite"></div>' +
      '<div class="foot">powered by <a href="' + ORIGIN + '/" target="_blank" rel="noopener">高速料金計算</a></div>';
    root.appendChild(box);

    var fromInput = box.querySelector(".from");
    var toInput = box.querySelector(".to");
    var button = box.querySelector(".calc");
    var out = box.querySelector(".out");
    fromInput.value = el.getAttribute("data-from") || "";
    toInput.value = el.getAttribute("data-to") || "";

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
            var input = side === "from" ? fromInput : toInput;
            input.value = c.lat + "," + c.lon;
            input.setAttribute("data-label", c.name + "IC");
            calc();
          });
          wrap.appendChild(b);
        });
        out.appendChild(wrap);
      }
    }

    function calc() {
      var from = fromInput.value.trim();
      var to = toInput.value.trim();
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
            var side = err.message && err.message.indexOf(from) >= 0 ? "from" : "to";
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
    [fromInput, toInput].forEach(function (input) {
      input.addEventListener("keydown", function (e) {
        if (e.key === "Enter") calc();
      });
    });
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
