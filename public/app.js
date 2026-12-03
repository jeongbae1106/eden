/* EDEN 화면 코드
 * 주소 뒤의 # 부분으로 페이지를 바꿉니다.
 *   #/login  로그인        #/signup  회원가입     #/me       내정보변경
 *   #/members 회원정보     #/score   점수입력     #/records  경기기록 (?m=회원id 로 다른 회원 기록)
 *   #/myrecords 내경기기록 (경기기록에서 내 이름을 누른 것과 같은 화면)
 *   #/ranking 랭킹 (년도 + 분기/반기/전체)
 */
"use strict";

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------- 저장소 ----------
 * 로그인 정보(이름/비번): 앱을 다시 열어도 자동 입력되도록 localStorage에 저장
 * 로그인 토큰: 탭을 닫으면 사라지도록 sessionStorage에 저장 (새로고침해도 유지)
 */
const store = {
  get(k, session) { try { return (session ? sessionStorage : localStorage).getItem(k); } catch { return null; } },
  set(k, v, session) { try { const s = session ? sessionStorage : localStorage; v == null ? s.removeItem(k) : s.setItem(k, v); } catch {} },
};
const auth = {
  get token() { return store.get("eden.token", true); },
  get me() { try { return JSON.parse(store.get("eden.me", true) || "null"); } catch { return null; } },
  save(token, me) { store.set("eden.token", token, true); store.set("eden.me", JSON.stringify(me), true); },
  setMe(me) { store.set("eden.me", JSON.stringify(me), true); },
  clear() { store.set("eden.token", null, true); store.set("eden.me", null, true); },
  remember(name, pw, guest = false) { store.set("eden.savedName", name); store.set("eden.savedPw", pw); store.set("eden.savedGuest", guest ? "1" : null); },
  saved() { return { name: store.get("eden.savedName") || "", pw: store.get("eden.savedPw") || "", guest: store.get("eden.savedGuest") === "1" }; },
  get isGuest() { return this.me?.grade === "게스트"; },
  get isAdmin() { return this.me?.grade === "관리자" || this.me?.grade === "개발자"; }, // 관리자 이상
};

/* ---------- API ---------- */
async function api(path, { method = "GET", body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (auth.token) headers.Authorization = "Bearer " + auth.token;
  let res;
  try {
    res = await fetch("/api" + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error("서버에 연결할 수 없습니다. 인터넷 연결을 확인해 주세요.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && auth.token && !path.startsWith("/login")) {
    auth.clear();
    toast(data.error || "다시 로그인해 주세요.");
    go("#/login");
    throw new Error(data.error || "로그인이 필요합니다.");
  }
  if (!res.ok) throw new Error(data.error || "요청을 처리하지 못했습니다.");
  return data;
}

/* ---------- 공통 UI ---------- */
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 2600);
}
function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
// 승률 = 승 ÷ (승+패+무). 무승부도 경기 수에 포함 (예: 1승 1무 1패 → 33.3%). 경기가 없으면 "—"
const pct = (w, l, d = 0) => (w + l + d ? (Math.round((w / (w + l + d)) * 1000) / 10).toFixed(1) + "%" : "—");
const todayYmd = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

let members = [];
let jokerMember = null; // 조커: 팀전용 가상 회원 (회원 목록에는 없고 대진표생성 팀전 목록 맨 끝에만 나옴)
async function loadMembers() {
  const data = await api("/members");
  members = data.members;
  jokerMember = data.joker ? { ...data.joker, joker: true } : null;
  return members;
}

/* ---------- 햄버거 메뉴 ---------- */
function openMenu(open) {
  $("#menu").hidden = !open;
  $("#menuScrim").hidden = !open;
  $("#menuBtn").setAttribute("aria-expanded", String(open));
  if (open) {
    const me = auth.me;
    $("#menuWho").textContent = me ? `${me.name}님` : "";
    const route = currentRoute().name;
    document.querySelectorAll("#menu a").forEach((a) => a.setAttribute("aria-current", a.getAttribute("href") === "#/" + route ? "page" : "false"));
    // 게스트는 점수입력·대진표(보기만) 페이지만 볼 수 있음. 구분선은 대진표 바로 위 것만 남김
    document.querySelectorAll("#menu a, #menu hr").forEach((el) => {
      const keep = el.tagName === "HR" ? el.nextElementSibling?.getAttribute("href") === "#/bracket" : GUEST_PAGES.has(el.getAttribute("href")?.slice(2));
      el.hidden = auth.isGuest && !keep;
    });
    $("#bracketNewLink").hidden = !auth.isAdmin; // 대진표생성: 관리자·개발자만
    $("#accountNewLink").hidden = !auth.isAdmin; // 계정생성: 관리자·개발자만
    $("#menuWho").textContent = me ? `${me.name}님${auth.isGuest ? " (게스트)" : ""}` : "";
  }
}
$("#menuBtn").addEventListener("click", () => openMenu($("#menu").hidden));
$("#menuScrim").addEventListener("click", () => openMenu(false));
$("#menu").addEventListener("click", (e) => {
  const a = e.target.closest("a");
  if (!a) return;
  // 메뉴의 '내경기기록'은 항상 기본 탭(분기)으로 열기
  if (a.id === "myRecordsLink") { recDefault(); if (location.hash === "#/myrecords") render(); }
  // 메뉴의 '경기기록'은 마지막으로 경기가 기록된 날짜로 열기
  if (a.getAttribute("href") === "#/records") { recState.day = ""; if (location.hash === "#/records") render(); }
  openMenu(false);
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") openMenu(false); });
$("#logoutBtn").addEventListener("click", async () => {
  openMenu(false);
  try { await api("/logout", { method: "POST" }); } catch {}
  auth.clear();
  go("#/login");
});

/* ---------- 라우터 ---------- */
function currentRoute() {
  const raw = location.hash.replace(/^#\/?/, "");
  const [name, qs] = raw.split("?");
  return { name: name || "", params: new URLSearchParams(qs || "") };
}
const PUBLIC = { login: viewLogin, signup: viewSignup };
const GUEST_PAGES = new Set(["score", "bracket"]); // 게스트가 볼 수 있는 페이지 (대진표는 보기만)
const PRIVATE = { score: viewScore, records: viewRecords, myrecords: viewMyRecords, ranking: viewRanking, me: viewMe, members: viewMembers,
  bracket: viewBracket, "bracket-new": viewBracketNew, "account-new": viewAccountNew };
const TITLES = { score: "점수입력", records: "경기기록", myrecords: "내경기기록", ranking: "랭킹", me: "내정보변경", members: "회원목록",
  bracket: "대진표", "bracket-new": "대진표생성", "account-new": "계정생성" };

/* 회원 기록 화면 주소: 나면 '내경기기록', 다른 회원이면 경기기록?m=id */
function recordsHref(memberId) {
  return String(memberId) === String(auth.me?.id) ? "#/myrecords" : `#/records?m=${memberId}`;
}
/* 내경기기록 = 경기기록에서 내 이름을 누른 화면 */
function viewMyRecords(view) {
  viewRecords(view, new URLSearchParams({ m: auth.me?.id ?? "" }));
}

/* ---------- 이전 화면 / 다음 화면 버튼 (상단바: 홈 · 캡처 · ‹ · › · 메뉴) ----------
 * 화면을 옮길 때마다 브라우저 기록(history)에 '몇 번째 화면인지(depth)'를 적어 둠.
 * 로그인 직후 첫 화면은 0번 → 돌아갈 화면이 없으므로 버튼 비활성. 다른 화면으로 갔다가 메뉴로 첫 화면에 와도
 * 새 기록(1번 이상)이라 버튼 활성. 버튼은 브라우저 '뒤로'와 같음 (아이폰 홈 화면 앱에는 뒤로 버튼이 없음)
 * 다음 화면 버튼: '뒤로'로 돌아온 뒤에만 활성 (브라우저 '앞으로'와 같음). 새 화면으로 이동하면 앞쪽 기록은 사라짐
 * max: 앞으로 갈 수 있는 가장 먼 화면 번호 (새로고침해도 유지되도록 sessionStorage에 보관) */
const nav = { depth: null, reset: false, max: Number(store.get("eden.navMax", true)) || 0 };
function trackDepth() {
  const st = history.state;
  let depth;
  if (nav.reset) { depth = 0; nav.reset = false; nav.max = 0; }
  else if (st && typeof st.depth === "number") depth = st.depth;   // 뒤로/앞으로 이동, 새로고침
  else { depth = nav.depth == null ? 0 : nav.depth + 1; nav.max = depth; } // 새 화면으로 이동: 앞쪽 기록 사라짐
  if (!st || st.depth !== depth) history.replaceState({ ...(st || {}), depth }, "");
  nav.depth = depth;
  if (nav.max < depth) nav.max = depth;
  store.set("eden.navMax", String(nav.max), true);
}
function updateBackBtn(show) {
  const b = $("#backBtn"), f = $("#fwdBtn");
  b.hidden = f.hidden = !show;
  b.disabled = !(nav.depth > 0);
  f.disabled = !(nav.depth < nav.max);
}
$("#backBtn").addEventListener("click", () => { if (nav.depth > 0) history.back(); });
$("#fwdBtn").addEventListener("click", () => { if (nav.depth < nav.max) history.forward(); });

function render() {
  openMenu(false);
  trackDepth();
  const { name, params } = currentRoute();
  const view = $("#view");
  if (PUBLIC[name] || !auth.token) {
    updateBackBtn(false); // 로그인·회원가입 화면에는 없음
    $("#topbar").hidden = true;
    view.className = "view auth";
    (PUBLIC[name] || viewLogin)(view, params);
    return;
  }
  const fn = PRIVATE[name];
  if (!fn) { go("#/score"); return; }
  if (auth.isGuest && !GUEST_PAGES.has(name)) { toast("게스트는 점수입력·대진표 페이지만 볼 수 있습니다."); go("#/score"); return; }
  $("#topbar").hidden = false;
  $("#camBtn").hidden = !auth.isAdmin; // 화면 캡처: 관리자·개발자만 (순서: 홈 · 캡처 · 이전 · 다음 · 메뉴)
  updateBackBtn(true);
  $("#pageTitle").textContent = TITLES[name];
  view.className = "view";
  fn(view, params);
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", render);

/* =================================================================== */
/* 로그인                                                               */
/* =================================================================== */
function viewLogin(view) {
  const saved = auth.saved();
  view.innerHTML = `
    <form class="card" id="loginForm" novalidate>
      <div class="auth-logo"><img src="/icons/logo.png" alt="EDEN Tennis Club" width="402" height="560"></div>
      <div class="field"><label for="lName">이름</label>
        <input class="inp" id="lName" autocomplete="username" value="${esc(saved.name)}" required></div>
      <div class="field"><label for="lPw">비번</label>
        <input class="inp" id="lPw" type="password" autocomplete="current-password" value="${esc(saved.pw)}" required></div>
      <label class="check"><input type="checkbox" id="lGuest"${saved.guest ? " checked" : ""}> 게스트 <span class="muted small">(회원이 아닌 방문자)</span></label>
      <p class="msg" id="lMsg"></p>
      <div class="btn-row">
        <button class="btn" type="submit">로그인</button>
        <button class="btn ghost" type="button" id="toSignup">회원가입</button>
      </div>
    </form>`;
  $("#toSignup").onclick = () => go("#/signup");
  $("#loginForm").onsubmit = async (e) => {
    e.preventDefault();
    const name = $("#lName").value.trim(), pw = $("#lPw").value;
    const msg = $("#lMsg");
    if (!name) { msg.textContent = "이름을 입력해 주세요."; $("#lName").focus(); return; }
    if (!pw) { msg.textContent = "비밀번호를 입력해 주세요."; $("#lPw").focus(); return; }
    const btn = e.submitter || $("#loginForm .btn"); btn.disabled = true;
    try {
      const guest = $("#lGuest").checked;
      const data = await api("/login", { method: "POST", body: { name, password: pw, guest } });
      auth.save(data.token, data.member);
      auth.remember(data.member.name, pw, guest);
      nav.reset = true; // 로그인 후 첫 화면: 이전 화면 버튼 비활성
      go("#/score");
    } catch (err) {
      msg.textContent = err.message;
      btn.disabled = false;
    }
  };
}

/* =================================================================== */
/* 회원가입                                                             */
/* =================================================================== */
/* 계정생성 (관리자·개발자): 회원가입 화면 + [게스트로 계정 생성] 체크박스 (체크하면 게스트, 아니면 정회원) */
function viewAccountNew(view) {
  if (!auth.isAdmin) { toast("계정생성은 관리자만 할 수 있습니다."); go("#/score"); return; }
  viewSignup(view, null, true);
}

function viewSignup(view, params, admin = false) {
  view.innerHTML = `
    <form class="card" id="signupForm" novalidate>
      <h1>회원가입</h1>
      <div class="field"><label for="sName">이름</label>
        <input class="inp" id="sName" maxlength="20" autocomplete="name" placeholder="실명으로 입력해주세요."></div>
      <div class="field"><label for="sPhone">전화번호</label>
        <input class="inp" id="sPhone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="010-1234-5678"></div>
      <div class="field"><label for="sPw">비번</label>
        <input class="inp" id="sPw" type="password" autocomplete="new-password" placeholder="4자 이상"></div>
      <div class="field"><label for="sPw2">비번 확인</label>
        <input class="inp" id="sPw2" type="password" autocomplete="new-password" placeholder="비번을 한 번 더 입력"></div>
      ${admin ? `<label class="check guest-check"><input type="checkbox" id="sGuest"> 게스트로 계정 생성</label>` : ""}
      <p class="msg" id="sMsg"></p>
      <div class="btn-row">
        <button class="btn" type="submit">가입</button>
        <button class="btn ghost" type="button" id="cancel">취소</button>
      </div>
    </form>`;
  phoneFormat($("#sPhone"));
  ["sPw", "sPw2"].forEach((id) => $("#" + id).addEventListener("input", () => { $("#sPw2").classList.remove("bad"); $("#sMsg").textContent = ""; }));
  $("#cancel").onclick = () => go(admin ? "#/members" : "#/login");
  if (admin) {
    // 계정생성: 전화번호 010-0000-0000, 비번 1234를 미리 채우고 비번은 숫자 그대로 보이게
    $("#sPhone").value = "010-0000-0000";
    ["sPw", "sPw2"].forEach((id) => { const el = $("#" + id); el.type = "text"; el.value = "1234"; el.autocomplete = "off"; });
    // [게스트로 계정 생성] 체크 → 게스트 등급, 체크 안 함 → 정회원 등급
    $("#sGuest").onchange = (e) => { $("#sPhone").placeholder = e.target.checked ? "게스트는 비워도 됩니다" : "010-1234-5678"; };
  }
  $("#signupForm").onsubmit = async (e) => {
    e.preventDefault();
    const body = { name: $("#sName").value.trim(), phone: $("#sPhone").value, password: $("#sPw").value };
    const msg = $("#sMsg");
    if (!body.password) { msg.textContent = "비밀번호를 입력해 주세요."; $("#sPw").focus(); return; }
    if (body.password !== $("#sPw2").value) {
      msg.textContent = "비밀번호가 서로 다릅니다. 다시 확인해 주세요.";
      $("#sPw2").classList.add("bad"); $("#sPw2").select(); return;
    }
    const btn = e.submitter || e.target.querySelector("[type=submit]"); btn.disabled = true;
    if (admin) { // 계정생성: 체크박스로 정한 등급으로 만들고, 내 로그인은 그대로
      const grade = $("#sGuest").checked ? "게스트" : "정회원";
      try {
        await api("/members", { method: "POST", body: { ...body, grade } });
        toast(`${body.name}님을 ${grade} 계정으로 생성했습니다.`);
        go("#/members");
      } catch (err) { $("#sMsg").textContent = err.message; btn.disabled = false; }
      return;
    }
    try {
      const res = await api("/signup", { method: "POST", body });
      auth.remember(body.name, body.password, false);
      toast(res.upgraded ? "게스트에서 정회원으로 전환되었습니다. 로그인해 주세요." : "가입되었습니다. 로그인해 주세요.");
      go("#/login");
    } catch (err) {
      $("#sMsg").textContent = err.message;
      btn.disabled = false;
    }
  };
}

function phoneFormat(input) {
  input.addEventListener("input", () => {
    const d = input.value.replace(/\D/g, "").slice(0, 11);
    input.value = d.length < 4 ? d : d.length < 8 ? `${d.slice(0, 3)}-${d.slice(3)}` : d.length < 11 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  });
}

/* =================================================================== */
/* 내정보변경                                                           */
/* =================================================================== */
/* 내정보변경 (#/me) · 다른 회원 정보 수정 (#/me?m=회원id, 개발자만) */
async function viewMe(view, params) {
  const targetId = Number(params?.get("m")) || null;
  const other = targetId && targetId !== auth.me?.id; // 다른 회원 수정 (개발자)
  if (other) $("#pageTitle").textContent = "회원정보 수정";
  view.innerHTML = `<div class="card"><p class="muted">불러오는 중…</p></div>`;
  let me;
  try { me = (await api(other ? `/members/${targetId}` : "/me")).member; } catch (err) { view.innerHTML = `<div class="card"><p class="msg">${esc(err.message)}</p></div>`; return; }
  view.innerHTML = `
    <form class="card" id="meForm" novalidate>
      <h1>${other ? `${esc(me.name)} 님 회원정보 수정` : "내정보변경"}</h1>
      <div class="field"><label for="mName">이름</label>
        <input class="inp" id="mName" maxlength="20" value="${esc(me.name)}"></div>
      <div class="field"><label for="mPhone">전화번호</label>
        <input class="inp" id="mPhone" type="tel" inputmode="numeric" value="${esc(me.phone)}"></div>
      <div class="field"><label for="mPw">비번</label>
        <input class="inp" id="mPw" type="password" autocomplete="new-password" placeholder="••••  (바꿀 때만 입력)"></div>
      <p class="small muted" style="margin:0">가입일 ${esc(me.joined)} · 이름을 바꾸면 지금까지의 경기 기록에도 새 이름이 표시됩니다.</p>
      <p class="msg" id="mMsg"></p>
      <div class="btn-row">
        <button class="btn" type="submit">변경</button>
        <button class="btn ghost" type="button" id="mCancel">취소</button>
      </div>
    </form>`;
  phoneFormat($("#mPhone"));
  $("#mCancel").onclick = () => go(other ? "#/members" : "#/score");
  $("#meForm").onsubmit = async (e) => {
    e.preventDefault();
    const msg = $("#mMsg"); msg.className = "msg"; msg.textContent = "";
    const pw = $("#mPw").value;
    const body = { name: $("#mName").value.trim(), phone: $("#mPhone").value };
    if (pw) body.password = pw;
    const btn = e.submitter || e.target.querySelector("[type=submit]"); btn.disabled = true;
    try {
      if (other) { // 다른 회원: 내 로그인 정보는 그대로
        const data = await api(`/members/${targetId}`, { method: "PUT", body });
        $("#mPw").value = "";
        $("#meForm h1").textContent = `${data.member.name} 님 회원정보 수정`;
        msg.className = "msg ok"; msg.textContent = "변경되었습니다.";
        toast(`${data.member.name}님의 회원정보를 변경했습니다.`);
        return;
      }
      const data = await api("/me", { method: "PUT", body });
      auth.setMe(data.member);
      const saved = auth.saved();
      auth.remember(data.member.name, pw || saved.pw);
      $("#mPw").value = "";
      msg.className = "msg ok"; msg.textContent = "변경되었습니다.";
      toast("내 정보를 변경했습니다.");
    } catch (err) {
      msg.textContent = err.message;
    } finally { btn.disabled = false; }
  };
}

/* =================================================================== */
/* 회원정보                                                             */
/* =================================================================== */
const GRADE_TAG = { "게스트": '<span class="guest-tag">게스트</span>', "관리자": '<span class="admin-tag">관리자</span>' }; // 개발자는 표시 없음

async function viewMembers(view) {
  view.innerHTML = `<div class="card"><p class="muted">불러오는 중…</p></div>`;
  try { await loadMembers(); } catch (err) { view.innerHTML = `<div class="card"><p class="msg">${esc(err.message)}</p></div>`; return; }
  const myId = auth.me?.id;
  // 내 등급은 회원 목록의 최신 값으로 (로그인 뒤 등급이 바뀌었을 수 있음)
  const mine = members.find((m) => m.id === myId);
  if (mine && auth.me && auth.me.grade !== mine.grade) auth.setMe({ ...auth.me, grade: mine.grade });
  // 게스트(등급이 게스트이거나 이름에 '게스트'가 들어간 회원)는 맨 아래, 일반 회원과 구분선으로 나눔
  const isGuest = (m) => m.grade === "게스트" || m.name.includes("게스트");
  const regular = members.filter((m) => !isGuest(m)), guests = members.filter(isGuest);
  const item = (m) => `
          <li><a href="${recordsHref(m.id)}" data-id="${m.id}">
            <span class="nm">${esc(m.name)}</span>${m.id === myId ? '<span class="me-tag">나</span>' : ""}${GRADE_TAG[m.grade] || ""}
            <span class="dt">${esc(m.joined)}</span><span class="go" aria-hidden="true">›</span>
          </a></li>`;
  view.innerHTML = `
    <div class="card">
      <div class="head-row"><h1>회원 목록</h1><span class="count">정회원 ${regular.length}명, 게스트 ${guests.length}명</span></div>
      <ul class="member-list">
        ${regular.map(item).join("")}
        ${regular.length && guests.length ? '<li class="sep" role="separator"><span>게스트</span></li>' : ""}
        ${guests.map(item).join("")}
      </ul>
    </div>`;
  setupGradeHold(view.querySelector(".member-list"), view); // 꾹 누르면 메뉴 (보이는 항목은 등급·본인 여부에 따라 다름)
}

/* 회원정보: 이름을 꾹 누르면(0.5초) 메뉴 (관리자 지정/해제 · 회원정보 수정 · 회원정보 삭제).
 * - 메뉴가 뜬 뒤 손가락을 떼지 않고 메뉴 위로 옮겨서 떼면 바로 선택
 * - 메뉴 밖에서 떼면 메뉴는 그대로 남아 있어 톡 눌러 고를 수 있음 (바깥을 누르면 닫힘)
 * - 짧게 누르면 지금처럼 그 회원의 경기기록으로 이동
 * - PC: 마우스로 꾹 누르거나 오른쪽 클릭 */
function setupGradeHold(listEl, view) {
  const HOLD_MS = 500;
  let timer = null, start = null, menu = null, opened = false, swallowClick = false;

  const target = (a) => members.find((m) => m.id === Number(a.dataset.id));
  /* 메뉴 항목
   *  - 관리자로 변경/해제, 정회원으로 변경(게스트), 게스트로 변경(정회원), 회원정보 삭제: 관리자·개발자 (본인 삭제 불가, 관리자는 개발자 삭제 불가)
   *  - 회원정보 수정: 개발자, 본인 */
  const actions = (m) => {
    const myId = auth.me?.id, isDev = auth.me?.grade === "개발자", self = m.id === myId;
    const list = [];
    if (auth.isAdmin && m.grade === "정회원") list.push({ kind: "grade", label: "관리자로 변경", grade: "관리자" });
    if (auth.isAdmin && m.grade === "관리자") list.push({ kind: "grade", label: "관리자 해제", grade: "정회원" });
    if (auth.isAdmin && m.grade === "게스트") list.push({ kind: "grade", label: "정회원으로 변경", grade: "정회원", fromGuest: true });
    if (auth.isAdmin && m.grade === "정회원" && !self) list.push({ kind: "grade", label: "게스트로 변경", grade: "게스트" });
    if (isDev || self) list.push({ kind: "edit", label: "회원정보 수정" });
    if (auth.isAdmin && !self && (m.grade !== "개발자" || isDev)) list.push({ kind: "delete", label: "회원정보 삭제" });
    return list;
  };

  function closeMenu() {
    menu?.remove(); menu = null;
    document.querySelectorAll(".member-list a.holding").forEach((a) => a.classList.remove("holding"));
  }
  function openMenu(a, x, y) {
    const m = target(a), acts = m ? actions(m) : [];
    if (!acts.length) return false;
    closeMenu();
    a.classList.add("holding");
    navigator.vibrate?.(15);
    menu = document.createElement("div");
    menu.className = "hold-menu";
    menu.setAttribute("role", "menu");
    menu.innerHTML = `<div class="hold-title">${esc(m.name)}</div>
      ${acts.map((act, i) => `<button type="button" role="menuitem" data-i="${i}"${act.kind === "delete" ? ' class="danger"' : ""}>${act.label}</button>`).join("")}`;
    document.body.appendChild(menu);
    // 손가락 위쪽에 띄움 (손가락에 가리지 않게). 화면 밖으로 나가지 않도록 보정
    const w = menu.offsetWidth, h = menu.offsetHeight;
    const left = Math.min(Math.max(8, x - w / 2), window.innerWidth - w - 8);
    let top = y - h - 24;
    if (top < 8) top = y + 24;
    menu.style.left = left + "px"; menu.style.top = top + "px";
    menu.querySelectorAll("button").forEach((b) => { b.onclick = () => choose(m, acts[Number(b.dataset.i)]); });
    return true;
  }
  async function choose(m, act) {
    closeMenu();
    if (act.kind === "edit") { go(m.id === auth.me?.id ? "#/me" : `#/me?m=${m.id}`); return; }
    try {
      if (act.kind === "delete") {
        if (!confirm(`${m.name}님의 회원정보를 삭제할까요?\n삭제하면 회원목록·경기기록·랭킹에서 빠지고 로그인할 수 없습니다.`)) return;
        await api(`/members/${m.id}`, { method: "DELETE" });
        toast(`${m.name}님의 회원정보를 삭제했습니다.`);
      } else if (act.fromGuest) { // 게스트 → 정회원 (이름에 '게스트'가 들어가면 변경 안 함)
        if (m.name.includes("게스트")) { toast("게스트는 정회원으로 변경할 수 없습니다."); return; }
        await api(`/members/${m.id}/grade`, { method: "PUT", body: { grade: act.grade } });
        toast(`${m.name}님을 정회원으로 변경했습니다.`);
      } else if (act.grade === "게스트") { // 정회원 → 게스트
        if (!confirm(`${m.name}님을 게스트로 변경할까요?\n게스트는 점수입력·대진표만 볼 수 있고, 랭킹에서 빠집니다.`)) return;
        await api(`/members/${m.id}/grade`, { method: "PUT", body: { grade: act.grade } });
        toast(`${m.name}님을 게스트로 변경했습니다.`);
      } else {
        await api(`/members/${m.id}/grade`, { method: "PUT", body: { grade: act.grade } });
        toast(act.grade === "관리자" ? `${m.name}님을 관리자로 변경했습니다.` : `${m.name}님의 관리자를 해제했습니다.`);
      }
      await viewMembers(view);
    } catch (err) { toast(err.message); }
  }
  const itemAt = (x, y) => document.elementFromPoint(x, y)?.closest(".hold-menu button");
  const hover = (x, y) => { const b = itemAt(x, y); menu?.querySelectorAll("button").forEach((el) => el.classList.toggle("on", el === b)); return b; };

  /* ---- 터치 ---- */
  listEl.addEventListener("touchstart", (e) => {
    const a = e.target.closest("a[data-id]");
    if (!a || e.touches.length !== 1) return;
    const t = e.touches[0];
    start = { x: t.clientX, y: t.clientY, a }; opened = false;
    clearTimeout(timer);
    timer = setTimeout(() => { if (start) opened = openMenu(a, start.x, start.y); }, HOLD_MS);
  }, { passive: true });
  listEl.addEventListener("touchmove", (e) => {
    if (!start) return;
    const t = e.touches[0];
    if (opened) { e.preventDefault(); e.stopPropagation(); hover(t.clientX, t.clientY); return; } // 메뉴가 떠 있으면 화면은 움직이지 않음
    if (Math.abs(t.clientX - start.x) > 10 || Math.abs(t.clientY - start.y) > 10) { clearTimeout(timer); start = null; } // 스크롤
  }, { passive: false });
  listEl.addEventListener("touchend", (e) => {
    clearTimeout(timer);
    if (!start) return;
    const wasOpened = opened; start = null; opened = false;
    if (!wasOpened) return; // 짧게 누름 → 평소처럼 링크 이동
    e.preventDefault(); // 꾹 누른 경우 링크 이동 막기
    const t = e.changedTouches[0];
    const b = itemAt(t.clientX, t.clientY);
    if (b) b.click(); // 손가락을 메뉴 위에서 뗌 → 선택
  }, { passive: false });
  listEl.addEventListener("touchcancel", () => { clearTimeout(timer); start = null; opened = false; });

  /* ---- 마우스 (PC) ---- */
  listEl.addEventListener("mousedown", (e) => {
    if (e.button !== 0 || e.sourceCapabilities?.firesTouchEvents) return;
    const a = e.target.closest("a[data-id]");
    if (!a) return;
    clearTimeout(timer);
    timer = setTimeout(() => { opened = openMenu(a, e.clientX, e.clientY); }, HOLD_MS);
  });
  listEl.addEventListener("mouseup", () => clearTimeout(timer));
  listEl.addEventListener("mouseleave", () => clearTimeout(timer));
  listEl.addEventListener("contextmenu", (e) => {
    const a = e.target.closest("a[data-id]");
    if (!a) return;
    e.preventDefault(); // 안드로이드 길게 누르기 메뉴·PC 오른쪽 메뉴 대신
    if (!menu && e.button === 2) opened = openMenu(a, e.clientX, e.clientY);
  });
  // 꾹 누른 뒤 따라오는 클릭은 무시 (링크 이동 막기)
  listEl.addEventListener("click", (e) => {
    if (menu || opened || swallowClick) { e.preventDefault(); opened = false; swallowClick = false; }
  });
  // 메뉴 밖을 누르면 닫기
  const outside = (e) => {
    if (!listEl.isConnected) { document.removeEventListener("pointerdown", outside, true); closeMenu(); return; }
    if (menu && !e.target.closest(".hold-menu") && !e.target.closest(".member-list a.holding")) {
      closeMenu();
      swallowClick = true; setTimeout(() => { swallowClick = false; }, 500); // 닫기만 하고 다른 회원으로 이동하지 않음
    }
  };
  document.addEventListener("pointerdown", outside, true);
  window.addEventListener("hashchange", closeMenu, { once: true });
}

/* =================================================================== */
/* 통계 표 (점수입력 하단 / 경기기록 공용)                               */
/* =================================================================== */
function statsHtml(s, { selfLabel, linkable, selfLink = false }) {
  const o = s.overall, n = o.w + o.l + o.d;
  const rows = (list) => list.length
    ? `<table class="stat-table"><thead><tr><th>이름</th><th>승</th><th>패</th><th>승률</th></tr></thead><tbody>${
        list.map((r) => `<tr${linkable ? ` class="link" data-member="${r.id}"` : ""}><td>${esc(r.name)}</td><td class="w">${r.w}</td><td class="l">${r.l}</td><td class="rate">${pct(r.w, r.l, r.d)}</td></tr>`).join("")
      }</tbody></table>`
    : `<p class="empty">기록 없음</p>`;
  return `
    <div class="stats">
      <div class="stat-group">
        <h3>${selfLink
          ? `<button type="button" class="self-link" data-member="${s.member.id}">${esc(selfLabel)} <span aria-hidden="true">›</span></button>`
          : esc(selfLabel)}</h3>
        <div class="hero-stat">
          <span><b class="w">${o.w}</b> 승</span><span><b class="l">${o.l}</b> 패</span>
          ${s.elo != null ? `<span class="elo" title="모든 경기로 계산한 ELO 포인트 (시작 500)"><b>${Math.round(s.elo)}</b> ELO</span>` : ""}
          <span class="rate"><b>${pct(o.w, o.l, o.d)}</b><br><span class="small muted">${n}경기</span></span>
        </div>
        ${n ? `<div class="bar" aria-hidden="true"><i class="w" style="width:${(o.w / n) * 100}%"></i><i class="d" style="width:${(o.d / n) * 100}%"></i></div>` : ""}
      </div>
      <section class="stat-group stat-section"><h3>파트너 <span class="sec-count">${s.partners.length}명</span></h3>${rows(s.partners)}</section>
      <section class="stat-group stat-section"><h3>상대편 <span class="sec-count">${s.opponents.length}명</span></h3>${rows(s.opponents)}</section>
      ${s.byCourt ? `<section class="stat-group stat-section"><h3>코트</h3>
        <table class="stat-table"><thead><tr><th>코트</th><th>승</th><th>패</th><th>승률</th></tr></thead><tbody>${
          s.byCourt.map((c) => `<tr><td>${courtTag(c.court, true)}</td><td class="w">${c.w}</td><td class="l">${c.l}</td><td class="rate">${pct(c.w, c.l, c.d)}</td></tr>`).join("")
        }</tbody></table></section>` : ""}
      ${s.byTemp ? `<section class="stat-group stat-section"><h3>기온 <span class="sec-count">5°C 단위</span></h3>${s.byTemp.length
        ? `<table class="stat-table"><thead><tr><th>기온</th><th>승</th><th>패</th><th>승률</th></tr></thead><tbody>${
            s.byTemp.map((t) => `<tr><td class="${t.from == null ? "muted" : "num"}">${t.from == null ? "기온 없음" : `${t.from}~${t.to}°C`}</td><td class="w">${t.w}</td><td class="l">${t.l}</td><td class="rate">${pct(t.w, t.l, t.d)}</td></tr>`).join("")
          }</tbody></table>`
        : `<p class="empty">기록 없음</p>`}</section>` : ""}
    </div>`;
}

/* =================================================================== */
/* 점수입력                                                             */
/* =================================================================== */
const scoreState = { type: "doubles" };

async function viewScore(view) {
  const me = auth.me;
  view.innerHTML = `
    <div class="card">
      <div class="tabs" role="tablist">
        <button role="tab" data-type="singles" aria-selected="${scoreState.type === "singles"}">단식</button>
        <button role="tab" data-type="doubles" aria-selected="${scoreState.type === "doubles"}">복식</button>
      </div>
      <div id="scoreArea" class="${scoreState.type}"></div>
    </div>
    <div class="card">
      <div class="head-row"><h2>오늘 경기 기록</h2><span class="count num" id="todayDate">${todayYmd()}</span></div>
      <div id="todayStats"><p class="muted">불러오는 중…</p></div>
    </div>
    <ul class="rank-notes small muted score-notes">
      <li>매 경기 무승부 없이 승패 결정함 (5:5 타이브레이크 , 5점 선취 승)</li>
      <li>승 +2점, 패 -1점 승점 부여</li>
      <li>매 경기 승패는 승팀이 작성하며 게스트(성명 확인)도 동일하게 기재 (기록은 최대 5경기까지 순서대로)</li>
      <li>이번 경기(무작위) 승자는 다음 경기에서 패자와 페어함. 두 코트 사용 시 1경기 승자팀간 패자팀간 파트너 변경하여 경기</li>
    </ul>`;

  view.querySelectorAll(".tabs button").forEach((b) => {
    b.onclick = () => { scoreState.type = b.dataset.type; viewScore(view); };
  });

  if (!auth.isGuest) loadMembers().catch(() => {});
  drawScoreArea(me);
  refreshToday();
}

function scoreOptions() {
  return `<option value="">점수</option>` + [0, 1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}">${n}</option>`).join("");
}

async function drawScoreArea(me) {
  const area = $("#scoreArea");
  const dbl = scoreState.type === "doubles";
  area.className = scoreState.type;
  if (auth.isGuest) {
    // 게스트: 오늘 진행된 모든 경기를 제목 줄과 함께 표시
    area.innerHTML = `
      ${scoreHeadHtml(dbl, "이름")}
      <div class="rows" id="savedRows"></div>
      <p class="small muted" style="margin:0">게스트는 점수를 입력할 수 없습니다. 오늘 진행된 경기 기록을 볼 수 있어요.</p>`;
    return;
  }
  area.innerHTML = `
    ${scoreHeadHtml(dbl, "내이름")}
    <div class="rows" id="savedRows"></div>
    <form class="add-row" id="addForm" novalidate>
      <div class="score-row">
        ${nameField("a1", "내 이름", me?.name || "")}
        ${dbl ? nameField("a2", "파트너") : ""}
        <select class="inp c-sa" id="sa" aria-label="${dbl ? "우리팀 점수" : "내 점수"}">${scoreOptions()}</select>
        <select class="inp c-sb" id="sb" aria-label="${dbl ? "상대팀 점수" : "상대 점수"}">${scoreOptions()}</select>
        ${nameField("b1", dbl ? "상대 1" : "상대 이름")}
        ${dbl ? nameField("b2", "상대 2") : ""}
        <select class="inp c-ct" id="ct" aria-label="코트">${COURTS.map((c) => `<option value="${c}"${c === lastCourt() ? " selected" : ""}>${c}</option>`).join("")}</select>
      </div>
      <p class="msg" id="addMsg"></p>
      <button class="btn" type="submit" id="addBtn">추가</button>
    </form>`;
  $("#addForm").onsubmit = (e) => { e.preventDefault(); addMatch(); };
  $("#ct").onchange = (e) => store.set("eden.court", e.target.value); // 마지막 코트 기억
  area.querySelectorAll(".inp").forEach((el) => el.addEventListener("input", () => { el.classList.remove("bad"); $("#addMsg").textContent = ""; }));
  area.querySelectorAll(".ac").forEach(setupNamePicker);
}

/* ---------- 이름 자동완성 ----------
 * 브라우저 기본 목록(datalist)은 브라우저마다 위치·모양이 달라서 직접 만든 목록을 씁니다.
 * 입력칸 바로 아래에 회원 이름을 보여주고, 다른 칸에 이미 넣은 이름은 빼고 보여줍니다.
 */
function nameField(id, placeholder, value = "", area = id) {
  return `<div class="ac c-${area}">
    <input class="inp" id="${id}" autocomplete="off" autocapitalize="off" spellcheck="false"
      role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}-list"
      placeholder="${esc(placeholder)}" value="${esc(value)}">
    <ul class="ac-list" id="${id}-list" role="listbox" hidden></ul>
  </div>`;
}

/* 한글 → 자모 문자열 (겹모음·겹받침도 낱자로 풀어서, 입력 중인 글자도 비교 가능하게) */
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const JUNG = ["ㅏ","ㅐ","ㅑ","ㅒ","ㅓ","ㅔ","ㅕ","ㅖ","ㅗ","ㅗㅏ","ㅗㅐ","ㅗㅣ","ㅛ","ㅜ","ㅜㅓ","ㅜㅔ","ㅜㅣ","ㅠ","ㅡ","ㅡㅣ","ㅣ"];
const JONG = ["","ㄱ","ㄲ","ㄱㅅ","ㄴ","ㄴㅈ","ㄴㅎ","ㄷ","ㄹ","ㄹㄱ","ㄹㅁ","ㄹㅂ","ㄹㅅ","ㄹㅌ","ㄹㅍ","ㄹㅎ","ㅁ","ㅂ","ㅂㅅ","ㅅ","ㅆ","ㅇ","ㅈ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"];
const JAMO_SPLIT = { "ㅘ": "ㅗㅏ", "ㅙ": "ㅗㅐ", "ㅚ": "ㅗㅣ", "ㅝ": "ㅜㅓ", "ㅞ": "ㅜㅔ", "ㅟ": "ㅜㅣ", "ㅢ": "ㅡㅣ",
  "ㄳ": "ㄱㅅ", "ㄵ": "ㄴㅈ", "ㄶ": "ㄴㅎ", "ㄺ": "ㄹㄱ", "ㄻ": "ㄹㅁ", "ㄼ": "ㄹㅂ", "ㄽ": "ㄹㅅ", "ㄾ": "ㄹㅌ", "ㄿ": "ㄹㅍ", "ㅀ": "ㄹㅎ", "ㅄ": "ㅂㅅ" };
function toJamo(str) {
  let out = "";
  for (const ch of str) {
    const c = ch.charCodeAt(0) - 0xac00;
    if (c >= 0 && c < 11172) out += CHO[Math.floor(c / 588)] + JUNG[Math.floor((c % 588) / 28)] + JONG[c % 28];
    else out += JAMO_SPLIT[ch] || ch;
  }
  return out;
}
const initials = (str) => [...str].map((ch) => { const c = ch.charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch; }).join("");

function setupNamePicker(box) {
  const input = box.querySelector("input");
  const list = box.querySelector(".ac-list");
  let items = [], active = -1;

  // 같은 입력줄(추가 폼 또는 수정 창) 안의 다른 칸만 비교
  const scope = box.closest(".bk-editor, form") || document;
  const otherNames = () => [...scope.querySelectorAll(".ac input")]
    .filter((el) => el !== input).map((el) => el.value.trim().toLowerCase()).filter(Boolean);

  // 한 글자 이상 입력했을 때만 목록을 띄움 (목록이 짧아져 키보드에 가리지 않음).
  // 한글은 자모 단위로 비교: '기'(입력 중) → 김민수, 'ㄱ' → 김…·박기…, 'ㄱㅁㅅ'(초성) → 김민수
  function show() {
    const q = input.value.trim().toLowerCase();
    if (!q) { hide(); return; }
    const taken = new Set(otherNames());
    const qj = toJamo(q), qInitialsOnly = /^[ㄱ-ㅎ]+$/.test(q);
    const rank = (name) => {
      const n = name.toLowerCase(), nj = toJamo(n);
      if (nj.startsWith(qj)) return 0;                                   // 앞부분 일치
      if (qInitialsOnly && initials(n).startsWith(q)) return 1;          // 초성 일치
      // 중간 일치: 글자 경계부터 비교 ('스트' → 테스트1, 'ㅇ' → 강인수). 앞부분 일치가 목록 위에 옴
      if (qj.length >= 2 && [...n].some((_, k) => k > 0 && toJamo(n.slice(k)).startsWith(qj))) return 2;
      if (qInitialsOnly && initials(n).includes(q)) return 2;
      return -1;
    };
    items = members
      .filter((m) => !taken.has(m.name.toLowerCase()))
      .map((m) => ({ m, r: rank(m.name) }))
      .filter((x) => x.r >= 0)
      // 이름에 '게스트'가 들어간 회원은 맨 아래, 그 안에서는 일치 순위 → 가나다순
      .sort((a, b) => a.m.name.includes("게스트") - b.m.name.includes("게스트") || a.r - b.r || a.m.name.localeCompare(b.m.name, "ko"))
      .map((x) => x.m);
    if (!items.length || (items.length === 1 && items[0].name.toLowerCase() === q)) { hide(); return; }
    active = -1;
    list.innerHTML = items.map((m, i) => `<li role="option" id="${input.id}-opt-${i}" data-i="${i}">${esc(m.name)}${m.grade === "게스트" ? ' <span class="guest-tag">게스트</span>' : ""}</li>`).join("");
    list.hidden = false;
    list.scrollTop = 0;
    input.setAttribute("aria-expanded", "true");
    fit();
  }
  /* 목록 높이는 키보드 위로 실제 보이는 영역까지만(넘치면 목록 안에서 스크롤), 아래가 좁으면 입력칸 위로 펼침 */
  function fit() {
    if (!input.isConnected) { // 화면이 바뀌어 사라진 입력칸이면 정리
      window.visualViewport?.removeEventListener("resize", fit);
      return;
    }
    if (list.hidden) return;
    const vv = window.visualViewport;
    const viewTop = Math.max(vv ? vv.offsetTop : 0, $("#topbar")?.getBoundingClientRect().bottom || 0);
    const viewBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
    const r = input.getBoundingClientRect();
    const below = viewBottom - r.bottom - 8, above = r.top - viewTop - 8;
    const up = below < Math.min(list.scrollHeight, 150) && above > below;
    list.classList.toggle("up", up);
    list.style.maxHeight = Math.max(96, Math.min(280, up ? above : below)) + "px";
  }
  window.visualViewport?.addEventListener("resize", fit);
  function hide() {
    list.hidden = true; active = -1;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }
  function highlight(i) {
    active = (i + items.length) % items.length;
    list.querySelectorAll("li").forEach((li, k) => li.classList.toggle("on", k === active));
    input.setAttribute("aria-activedescendant", `${input.id}-opt-${active}`);
  }
  function pick(i) {
    input.value = items[i].name;
    input.classList.remove("bad");
    hide();
    // 다음 빈 이름 칸으로 이동
    const fields = [...scope.querySelectorAll(".ac input")];
    const next = fields.slice(fields.indexOf(input) + 1).find((el) => !el.value.trim());
    if (next) next.focus(); else input.blur();
  }

  input.addEventListener("focus", show);
  input.addEventListener("input", show);
  input.addEventListener("blur", () => setTimeout(hide, 120));
  input.addEventListener("keydown", (e) => {
    if (list.hidden) { if (e.key === "ArrowDown") { show(); e.preventDefault(); } return; }
    if (e.key === "ArrowDown") { highlight(active + 1); e.preventDefault(); }
    else if (e.key === "ArrowUp") { highlight(active - 1); e.preventDefault(); }
    else if (e.key === "Enter" && active >= 0) { pick(active); e.preventDefault(); }
    else if (e.key === "Escape") hide();
  });
  /* 목록 선택: 누를 때가 아니라 '손을 뗄 때' 선택. 목록을 스크롤한 경우(손가락이 움직였거나
     목록 위치가 바뀐 경우)는 선택하지 않음 → 긴 목록을 위아래로 밀어 볼 수 있음 */
  let touch = null;
  list.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    touch = { y: t.clientY, x: t.clientX, scroll: list.scrollTop, li: e.target.closest("li"), moved: false };
  }, { passive: true });
  list.addEventListener("touchmove", (e) => {
    if (!touch) return;
    const t = e.touches[0];
    if (Math.abs(t.clientY - touch.y) > 8 || Math.abs(t.clientX - touch.x) > 8) touch.moved = true;
  }, { passive: true });
  list.addEventListener("touchend", (e) => {
    const tc = touch; touch = null;
    if (!tc || !tc.li || tc.moved || Math.abs(list.scrollTop - tc.scroll) > 2) return;
    e.preventDefault(); // 뒤따르는 클릭 때문에 입력칸 포커스·키보드가 사라지지 않게
    pick(Number(tc.li.dataset.i));
  });
  list.addEventListener("touchcancel", () => { touch = null; });
  // 마우스(PC): 누를 때 입력칸 포커스 유지, 클릭(뗄 때) 선택
  list.addEventListener("mousedown", (e) => e.preventDefault());
  list.addEventListener("click", (e) => {
    const li = e.target.closest("li");
    if (li) pick(Number(li.dataset.i));
  });
}

/* 게임 점수 규칙: 한쪽은 반드시 6점(6:0~6:5), 동점은 5:5만 허용. 서버(src/index.js)도 같은 규칙으로 검사합니다. */
function checkGameScore(a, b) {
  if (a === b) return a === 5 ? null : "동점은 5:5만 입력할 수 있습니다.";
  if (a !== 6 && b !== 6) return "한쪽 점수는 반드시 6점이어야 합니다. (예: 6:4)";
  return null;
}

function validateRow() {
  const dbl = scoreState.type === "doubles";
  const ids = dbl ? ["a1", "a2", "b1", "b2"] : ["a1", "b1"];
  const labels = dbl ? { a1: "내 이름", a2: "파트너", b1: "상대 1", b2: "상대 2" } : { a1: "내 이름", b1: "상대 이름" };
  const known = new Set(members.map((m) => m.name.toLowerCase()));
  const values = {};
  for (const id of ids) {
    const v = $("#" + id).value.trim();
    values[id] = v;
    if (!v) return { el: id, msg: `${labels[id]}을(를) 입력해 주세요.` };
    if (members.length && !known.has(v.toLowerCase())) return { el: id, msg: `'${v}'은(는) 회원으로 등록되지 않은 이름입니다.` };
  }
  const lower = ids.map((id) => values[id].toLowerCase());
  if (new Set(lower).size !== lower.length) return { el: ids[lower.findIndex((v, i) => lower.indexOf(v) !== i)], msg: "같은 이름이 두 번 입력되었습니다." };
  // 출전한 회원 또는 관리자만 기록 가능
  if (!auth.isAdmin && !lower.includes((auth.me?.name || "").toLowerCase())) return { el: "a1", msg: "경기에 출전한 회원 또는 관리자만 입력할 수 있습니다." };
  const sa = $("#sa").value, sb = $("#sb").value;
  if (sa === "") return { el: "sa", msg: "점수를 선택해 주세요. (0~6)" };
  if (sb === "") return { el: "sb", msg: "점수를 선택해 주세요. (0~6)" };
  const scoreError = checkGameScore(Number(sa), Number(sb));
  if (scoreError) return { el: "sb", msg: scoreError };
  return {
    body: {
      type: scoreState.type,
      teamA: dbl ? [values.a1, values.a2] : [values.a1],
      teamB: dbl ? [values.b1, values.b2] : [values.b1],
      scoreA: Number(sa), scoreB: Number(sb),
      court: $("#ct").value,
    },
  };
}

async function addMatch() {
  const msg = $("#addMsg");
  msg.className = "msg"; msg.textContent = "";
  const v = validateRow();
  if (!v.body) {
    msg.textContent = v.msg;
    const el = $("#" + v.el); el.classList.add("bad"); el.focus();
    return;
  }
  const btn = $("#addBtn"); btn.disabled = true;
  try {
    await api("/matches", { method: "POST", body: v.body });
    toast("저장했습니다.");
    // 다음 경기를 입력할 수 있게 새 줄로 비우기 (내 이름은 유지)
    ["a2", "b1", "b2"].forEach((id) => { const el = $("#" + id); if (el) el.value = ""; });
    $("#sa").value = ""; $("#sb").value = "";
    await refreshToday();
    const next = $("#a2") || $("#b1"); next?.focus({ preventScroll: true });
  } catch (err) {
    msg.textContent = err.message;
    if (/등록되지 않은 이름/.test(err.message)) loadMembers().catch(() => {});
  } finally { btn.disabled = false; }
}

/* 오늘 경기한 모든 선수 목록 [랭킹][이름][승][패][무][승점][기금] (랭킹 순, 게스트는 아래). 승점 = 그날 승점 합
 * 랭킹 = 그날까지의 분기 랭킹 (게스트는 –). 전날 기준 랭킹보다 오르면 ▲n(빨강), 내리면 ▼n(파랑), n = 오르내린 계단 수 */
/* [기금] 체크박스: 그날 '패'가 있는 선수에게만 표시 (게스트는 기금을 내지 않으므로 없음). 누르면 바로 저장 (행을 눌러 이동하는 동작과 겹치지 않게) */
function setupFundChecks(root, day) {
  root.querySelectorAll("input[data-fund]").forEach((cb) => {
    cb.closest("td").addEventListener("click", (e) => e.stopPropagation());
    cb.onchange = async () => {
      cb.disabled = true;
      try { await api("/fund", { method: "PUT", body: { date: day, memberId: Number(cb.dataset.fund), paid: cb.checked } }); }
      catch (err) { cb.checked = !cb.checked; toast(err.message); }
      finally { cb.disabled = false; }
    };
  });
}
const rankArrow = (c) => c > 0 ? `<span class="rk-up" title="어제보다 ${c}계단 상승">▲<small>${c}</small></span>`
  : c < 0 ? `<span class="rk-down" title="어제보다 ${-c}계단 하락">▼<small>${-c}</small></span>` : ""; // ▲2 = 2계단 상승
function todayPlayersHtml(all, myId, { emptyText = "오늘 입력된 경기가 없습니다.", summary = true } = {}) {
  if (!all.players.length) return `<p class="empty">${esc(emptyText)}</p>`;
  // 일반 회원은 랭킹 순(같은 순위는 가나다순), 게스트(등급이 게스트이거나 이름에 '게스트'가 들어간 회원)는 맨 아래 가나다순
  const guest = (r) => r.grade === "게스트" || r.name.includes("게스트");
  const byRank = (a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || a.name.localeCompare(b.name, "ko");
  const players = [...all.players.filter((r) => !guest(r)).sort(byRank), ...all.players.filter(guest)];
  const fund = players.some((r) => "fund" in r); // [기금] 칸: 모든 회원에게 보임, 체크·해제는 관리자·개발자만
  return `
    ${summary ? `<p class="small muted" style="margin:0">경기 ${all.matches}건 · 선수 ${all.players.length}명</p>` : ""}
    <table class="stat-table day-players">
      <thead><tr><th class="rk">랭킹</th><th class="nm">이름</th><th>승</th><th>패</th><th class="pt">승점</th>${fund ? '<th class="fund">기금</th>' : ""}</tr></thead>
      <tbody>${players.map((r) => `
        <tr class="link${r.id === myId ? " mine" : ""}" data-member="${r.id}">
          <td class="rk"><span class="rk-num">${rankArrow(r.rankChange)}${r.rank ?? "–"}</span></td>
          <td class="nm">${esc(r.name)}${r.id === myId ? ' <span class="me-tag">나</span>' : ""}${r.grade === "게스트" ? ' <span class="guest-tag" title="게스트">게</span>' : ""}</td>
          <td class="w">${r.w}</td><td class="l">${r.l}</td><td class="pt">${r.points}</td>${fund ? `<td class="fund">${r.l > 0 && !guest(r) ? `<input type="checkbox" data-fund="${r.id}"${r.fund ? " checked" : ""}${auth.isAdmin ? "" : " disabled"} aria-label="${esc(r.name)} 기금">` : ""}</td>` : ""}
        </tr>`).join("")}
      </tbody>
    </table>
`;
}

/* ---------- 코트 ---------- */
const COURTS = ["강일", "해비치", "서테클", "광나루", "기타"]; // 코트 장소
const COURT_CLASS = { "강일": "gangil", "해비치": "haevichi", "서테클": "seotekle", "광나루": "gwangnaru", "기타": "etc" };
const lastCourt = () => (COURTS.includes(store.get("eden.court")) ? store.get("eden.court") : COURTS[0]);
const COURT_SHORT = { "강일": "강", "해비치": "해", "서테클": "서", "광나루": "광", "기타": "기" }; // 경기 줄용 약어 (입력칸·통계표는 이름 그대로)
const courtTag = (c, full = false) => (c ? `<span class="court ${COURT_CLASS[c] || ""}" title="${esc(c)}">${esc(full ? c : COURT_SHORT[c] || c)}</span>` : "");

/* 점수 줄 제목 (점수입력·경기기록 공용) */
function scoreHeadHtml(dbl, firstLabel) {
  return `<div class="score-head">
    <span class="c-a1">${firstLabel}</span>${dbl ? '<span class="c-a2">파트너</span>' : ""}
    <span class="c-sa">점수</span><span class="c-sb">점수</span>
    <span class="c-b1">상대이름</span>${dbl ? '<span class="c-b2">상대이름</span>' : ""}
    <span class="c-ct">코트</span>
  </div>`;
}

/* 저장된 경기 한 줄 (점수입력·경기기록 공용). 시간 없이 한 줄, 첫 이름 앞에 작게
 * no가 있으면 승/패/무 대신 경기 번호를 표시 (점수입력·경기기록 모두 번호 사용) */
function savedRowHtml(m, myId, no) {
  const cls = (p) => (p.id === myId ? "cell me" : "cell");
  const a = m.myTeam, b = m.oppTeam;
  const label = { W: "승", L: "패", D: "무" }[m.result];
  return `<div class="score-row saved" data-mid="${m.id}">
    <div class="${cls(a[0])} c-a1">${no ? `<span class="chip no num">${no}</span>` : `<span class="chip ${m.result.toLowerCase()}">${label}</span>`}<span class="nm">${esc(a[0].name)}</span></div>
    ${a[1] ? `<div class="${cls(a[1])} c-a2"><span class="nm">${esc(a[1].name)}</span></div>` : ""}
    <div class="cell sc num c-sa ${m.result === "L" ? "l" : "w"}">${m.myScore}</div>
    <div class="cell sc num c-sb ${m.result === "W" ? "l" : "w"}">${m.oppScore}</div>
    <div class="cell ${b[0].id === myId ? "me " : ""}c-b1"><span class="nm">${esc(b[0].name)}</span></div>
    ${b[1] ? `<div class="cell c-b2"><span class="nm">${esc(b[1].name)}</span></div>` : ""}
    <div class="cell c-ct">${courtTag(m.court)}</div>
  </div>`;
}

/* 경기기록 첫 화면용: 하루치 경기 목록 (복식/단식 나눠서, 각각 제목 줄 포함) */
/* 경기분석 칸 (경기 줄 바로 아래, [경기분석]을 누르면 보임)
 *   왼쪽 팀 | 항목 | 오른쪽 팀
 *   팀 기대승률 / 팀 ELO 변동량 */
const signed = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1);
function eloLineHtml(m) {
  if (!m.elo) return "";
  const { my, opp } = m.elo, cls = (v) => (v > 0 ? "up" : v < 0 ? "down" : "");
  return `<div class="elo-line" data-for="${m.id}">
    <div class="ea"><b>${Math.round(my.exp * 100)}%</b></div><div class="ek">기대승률</div><div class="eb"><b>${Math.round(opp.exp * 100)}%</b></div>
    <div class="ea"><b class="${cls(my.delta)}">${signed(my.delta)}</b></div><div class="ek">ELO 변동</div><div class="eb"><b class="${cls(opp.delta)}">${signed(opp.delta)}</b></div>
  </div>`;
}
/* [경기분석] 버튼: '경기 점수' 섹션 아래. 누를 때마다 분석 줄 보이기/숨기기 */
function analysisButton(section) {
  if (!section.querySelector(".elo-line")) return;
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "btn ghost analysis-btn"; btn.textContent = "경기분석";
  btn.onclick = () => { const on = section.classList.toggle("show-elo"); btn.textContent = on ? "경기분석 닫기" : "경기분석"; };
  section.appendChild(btn);
}

function dayMatchesHtml(matches, myId) {
  const groups = [["doubles", "복식"], ["singles", "단식"]]
    .map(([type, title]) => [type, title, matches.filter((m) => m.type === type)])
    .filter(([, , list]) => list.length);
  if (!groups.length) return "";
  return groups.map(([type, title, list]) => `
    <div class="${type} day-matches">
      ${groups.length > 1 ? `<h3 class="group-title">${title} ${list.length}경기</h3>` : ""}
      ${scoreHeadHtml(type === "doubles", "이름")}
      <div class="rows">${list.map((m, i) => savedRowHtml(m, myId, i + 1) + eloLineHtml(m)).join("")}</div>
    </div>`).join("");
}

async function refreshToday() {
  const me = auth.me;
  try {
    // 입력칸 위 경기 줄: 오늘 진행된 모든 경기 (대진표 경기 포함). 내가 나온 경기는 내 팀이 왼쪽
    const [today, all] = await Promise.all([api("/matches/day"), api("/stats/today-players")]);
    const rows = today.matches.filter((m) => m.type === scoreState.type);
    const box = $("#savedRows");
    if (box) {
      box.innerHTML = rows.map((m, i) => savedRowHtml(m, me?.id, i + 1)).join(""); // 승/패 대신 경기 번호
      if (!auth.isGuest) setupSavedRowEdit(box, rows);
    }
    const st = $("#todayStats");
    if (st) {
      st.innerHTML = todayPlayersHtml(all, me?.id);
      setupFundChecks(st, all.date);
      // 선수 이름을 누르면 그 회원의 경기기록(기본 탭: 분기)으로 이동
      st.querySelectorAll("tr[data-member]").forEach((tr) => {
        tr.onclick = () => {
          if (auth.isGuest) { toast("게스트는 경기기록을 조회할 수 없습니다."); return; }
          recDefault(); go(recordsHref(tr.dataset.member));
        };
      });
    }
  } catch (err) {
    const st = $("#todayStats"); if (st) st.innerHTML = `<p class="msg">${esc(err.message)}</p>`;
  }
}

/* =================================================================== */
/* 경기기록                                                             */
/* =================================================================== */
// period: today | quarter(이번 분기) | half(이번 반기) | year(올해) — 기간은 첫날 ~ 오늘
// day: '오늘' 탭에서 고른 날짜 / from·to: 기간 탭(1·6·12개월)에서 보고 있는 기간
const recState = { period: "quarter", day: "", from: "", to: "" };
/* 회원 경기기록 화면을 기본 탭(분기 = 이번 분기 첫날 ~ 오늘)으로. keepDay: '오늘' 탭에서 볼 날짜는 그대로 */
function recDefault(keepDay = false) {
  recState.period = "quarter";
  if (!keepDay || !recState.day) recState.day = todayYmd();
  resetRange("quarter");
}
const PERIOD_MONTHS = { quarter: 3, half: 6, year: 12 }; // 기간 단위(개월): 1·4·7·10월 / 1·7월 / 1월부터

// YYYY-MM-DD 기준 n개월 전/후 (말일 보정: 3/31의 1개월 전 → 2/28)
function shiftMonthsYmd(ymd, months) {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  return t.toISOString().slice(0, 10);
}
// 기간 탭을 누르면 '오늘을 포함한 최근 N개월'로 초기화
// 예) 10/15 기준 1개월 = 9/16 ~ 10/15 (N개월 전 같은 날의 다음 날부터)
function resetRange(period) {
  const today = todayYmd();
  recState.to = today;
  const [y, m] = today.split("-").map(Number);
  const startMonth = Math.floor((m - 1) / PERIOD_MONTHS[period]) * PERIOD_MONTHS[period] + 1;
  recState.from = `${y}-${String(startMonth).padStart(2, "0")}-01`;
}
function addDaysYmd(ymd, days) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/* 날짜 선택 + 좌우 [전날]/[다음날] 버튼. 오늘 이후로는 갈 수 없음 */
function dayNavHtml(id) {
  return `<div class="day-nav">
      <button type="button" class="day-step" data-step="-1" aria-label="전날">‹</button>
      <label class="date-box day-box"><input class="num day-pick" type="date" id="${id}" value="${recState.day}" max="${todayYmd()}" aria-label="날짜 선택"></label>
      <button type="button" class="day-step" data-step="1" aria-label="다음날">›</button>
    </div>`;
}
function bindDayNav(id, onChange) {
  const input = $("#" + id);
  const nav = input.closest(".day-nav");
  const next = nav.querySelector('[data-step="1"]');
  const sync = () => { next.disabled = recState.day >= todayYmd(); };
  const set = (day) => {
    const max = todayYmd();
    recState.day = !day ? max : day > max ? max : day;
    input.value = recState.day; sync(); onChange();
  };
  input.addEventListener("change", () => set(input.value));
  nav.querySelectorAll(".day-step").forEach((b) => {
    b.onclick = () => set(addDaysYmd(recState.day || todayYmd(), Number(b.dataset.step)));
  });
  sync();
}

function viewRecords(view, params) {
  const memberId = params.get("m");
  if (!memberId) return viewDayOverview(view);
  if (!["today", "quarter", "half", "year"].includes(recState.period)) recState.period = "quarter"; // 예전 탭 값
  if (!recState.day) recState.day = todayYmd();
  if (recState.period !== "today" && (!recState.from || !recState.to)) resetRange(recState.period);
  const tabs = [["today", "오늘"], ["quarter", "분기"], ["half", "반기"], ["year", "올해"]];
  const maxDay = todayYmd();
  view.innerHTML = `
    <div class="card">
      <div class="tabs" role="tablist">
        ${tabs.map(([k, label]) => `<button role="tab" data-p="${k}" aria-selected="${recState.period === k}">${label}</button>`).join("")}
      </div>
    </div>
    <div class="card">
      ${String(memberId) === String(auth.me?.id) ? "" : `<a class="back-link" href="#/records">‹ 날짜별 전체 기록</a>`}
      <div class="head-row"><h1 id="recTitle">경기기록</h1></div>
      ${recState.period === "today"
        ? dayNavHtml("rDay")
        : `<form class="range" id="rangeForm" novalidate>
            <label class="date-box"><input class="num" type="date" id="rFrom" value="${recState.from}" max="${maxDay}" aria-label="시작일"></label>
            <span>~</span>
            <label class="date-box"><input class="num" type="date" id="rTo" value="${recState.to}" max="${maxDay}" aria-label="종료일"></label>
          </form>`}
      <div id="recBody"><p class="muted">불러오는 중…</p></div>
    </div>`;

  view.querySelectorAll(".tabs button").forEach((b) => {
    b.onclick = () => {
      recState.period = b.dataset.p;
      if (recState.period !== "today") resetRange(recState.period);
      viewRecords(view, params);
    };
  });
  // 기간 탭: 시작일·종료일을 바꾸면 그 기간의 경기기록을 보여줌
  const onRange = () => { recState.from = $("#rFrom").value; recState.to = $("#rTo").value; loadRecords(memberId); };
  $("#rFrom")?.addEventListener("change", onRange);
  $("#rTo")?.addEventListener("change", onRange);
  // '오늘' 탭: 날짜를 바꾸면 그날의 경기기록을 보여줌
  if ($("#rDay")) bindDayNav("rDay", () => loadRecords(memberId));
  loadRecords(memberId);
}

/* 경기기록 첫 화면: 선택한 날짜에 경기한 모든 선수 (가나다순) */
async function viewDayOverview(view) {
  if (!recState.day) { // 처음 열 때(메뉴에서 선택 포함): 마지막 경기 기록일, 경기가 없으면 오늘
    view.innerHTML = `<div class="card"><p class="muted">불러오는 중…</p></div>`;
    try { recState.day = (await api("/matches/last-day")).date || todayYmd(); } catch { recState.day = todayYmd(); }
    if (currentRoute().name !== "records" || currentRoute().params.get("m")) return; // 그새 다른 화면으로 이동
  }
  view.innerHTML = `
    <div class="card">
      <h1>경기기록</h1>
      ${dayNavHtml("oDay")}
      <div id="oBody" class="day-overview"><p class="muted">불러오는 중…</p></div>
    </div>`;
  bindDayNav("oDay", loadDayOverview);
  loadDayOverview();
}

async function loadDayOverview() {
  const body = $("#oBody");
  body.innerHTML = `<p class="muted">불러오는 중…</p>`;
  try {
    const day = encodeURIComponent(recState.day);
    const [all, list] = await Promise.all([api("/stats/day-players?date=" + day), api("/matches/day?date=" + day)]);
    const isToday = recState.day === todayYmd();
    // 내경기기록처럼 섹션으로 나눔: [경기 점수] 경기 목록 / [선수] 선수별 승·패·무
    body.innerHTML = all.players.length
      ? `<section class="stat-group stat-section day-list">
           <h3>경기 점수 <span class="sec-count">${list.matches.length}경기</span></h3>${dayMatchesHtml(list.matches, auth.me?.id)}
         </section>
         <section class="stat-group stat-section">
           <h3>선수 <span class="sec-count">${all.players.length}명</span></h3>${todayPlayersHtml(all, auth.me?.id, { summary: false })}
         </section>`
      : `<p class="empty">${isToday ? "오늘 입력된 경기가 없습니다." : "이 날 입력된 경기가 없습니다."}</p>`;
    if (auth.isAdmin) { // 관리자·개발자: 경기 줄을 눌러 선수명·점수·코트 수정/삭제
      loadMembers().catch(() => {});
      setupSavedRowEdit(body, list.matches, { adminOnly: true, onDone: loadDayOverview });
    }
    setupFundChecks(body, all.date);
    const daySec = body.querySelector(".day-list"); if (daySec) analysisButton(daySec);
    if (auth.isAdmin && list.matches.length) { // [경기결과보고] (관리자·개발자만): 그날 경기 결과를 단체방에 붙여넣을 글로 정리
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = "btn report-btn"; btn.textContent = "경기결과보고";
      btn.onclick = async () => {
        if (!members.length) await loadMembers().catch(() => {}); // 게스트 판별에 회원 등급 필요
        showReport(matchReportText(recState.day, list.matches));
      };
      body.appendChild(btn);
    }
    body.querySelectorAll("tr[data-member]").forEach((tr) => {
      // 같은 날짜의 '오늘' 탭으로 그 선수 기록 열기
      tr.onclick = () => { recDefault(true); go(recordsHref(tr.dataset.member)); };
    });
  } catch (err) {
    body.innerHTML = `<p class="msg">${esc(err.message)}</p>`;
  }
}

/* ---------- 경기 결과 보고 ----------
 * 단체방에 그대로 붙여넣을 수 있는 글. 이긴 팀이 왼쪽, 팀 안의 이름과 개인별 목록은 가나다순.
 * 승점: 승 +2, 패 -1, 무 0 / 기금: 1패당 1천원, 하루 최대 3천원 (게스트는 기금 안내에서 제외) */
const FUND_PER_LOSS = 1000;
const FUND_MAX = 3000; // 하루 기금 상한 (4패 이상이어도 3천원)
const FUND_ACCOUNT = "카카오뱅크 7942-38-57478 조승호"; // 기금 입금 계좌 (바뀌면 여기만 고치면 됨)
const WEEKDAYS = "일월화수목금토";
const koSort = (a, b) => a.localeCompare(b, "ko");
const wonText = (n) => { // 1000 → 1천원, 12000 → 1만 2천원
  const man = Math.floor(n / 10000), cheon = Math.floor((n % 10000) / 1000);
  return [man ? `${man}만` : "", cheon ? `${cheon}천` : ""].filter(Boolean).join(" ") + "원";
};
function matchReportText(day, matches) {
  const [y, m, d] = day.split("-").map(Number);
  const wd = WEEKDAYS[new Date(y, m - 1, d).getDay()];
  const names = (team) => team.map((p) => p.name).sort(koSort).join(" ");
  const games = matches.map((x) => x.result === "L" // 이긴 팀을 왼쪽으로 (무승부는 입력 순서대로)
    ? `* ${names(x.oppTeam)} ${x.oppScore} : ${x.myScore} ${names(x.myTeam)}`
    : `* ${names(x.myTeam)} ${x.myScore} : ${x.oppScore} ${names(x.oppTeam)}`);
  // 개인별 승/패/무 (경기 줄에서 직접 계산)
  const rec = new Map();
  const add = (p, k) => { const r = rec.get(p.name) || { w: 0, l: 0, d: 0 }; r[k]++; rec.set(p.name, r); };
  for (const x of matches) {
    const mine = x.result === "W" ? "w" : x.result === "L" ? "l" : "d";
    const opp = mine === "w" ? "l" : mine === "l" ? "w" : "d";
    x.myTeam.forEach((p) => add(p, mine)); x.oppTeam.forEach((p) => add(p, opp));
  }
  const people = [...rec.keys()].sort(koSort).map((n) => {
    const r = rec.get(n), pts = r.w * 2 - r.l;
    const parts = [r.w && `${r.w}승`, r.l && `${r.l}패`, r.d && `${r.d}무`].filter(Boolean).join(" ");
    return `* ${n} ${parts} (${pts > 0 ? "+" + pts : pts})`;
  });
  // 기금: 같은 금액끼리 묶어서 금액이 적은 순. 게스트(등급이 게스트이거나 이름에 '게스트'가 들어간 계정)는 제외
  const isGuest = (n) => n.includes("게스트") || members.find((m) => m.name === n)?.grade === "게스트";
  const byAmount = new Map();
  for (const [n, r] of rec) if (r.l && !isGuest(n)) { const a = Math.min(r.l * FUND_PER_LOSS, FUND_MAX); byAmount.set(a, [...(byAmount.get(a) || []), n]); }
  const fund = [...byAmount.keys()].sort((a, b) => a - b).map((a) => `* ${wonText(a)} : ${byAmount.get(a).sort(koSort).join(", ")}`);
  return [
    `<${m}/${d}(${wd}) 경기 결과 보고>`, "",
    "■ 경기 결과", ...games, "",
    "■ 개인별 결과 (승 +2 · 패 -1)", ...people, "",
    "■ 기금 입금 안내", ...(fund.length ? fund : ["* 없음"]), "",
    `** ${FUND_ACCOUNT}`,
  ].join("\n");
}
/* 팝업이 떠 있는 동안 뒤쪽 화면이 스크롤되지 않게 고정 (아이폰은 overflow만으로는 안 막혀서 body를 고정) */
let scrollLockY = 0;
function lockScroll() {
  if (document.body.classList.contains("modal-open")) return;
  scrollLockY = window.scrollY;
  document.body.style.top = `-${scrollLockY}px`;
  document.body.classList.add("modal-open");
}
function unlockScroll() {
  if (document.querySelector(".modal")) return; // 다른 팝업이 남아 있으면 그대로
  document.body.classList.remove("modal-open");
  document.body.style.top = "";
  window.scrollTo(0, scrollLockY);
}

/* 보고 글 팝업: 글 + [복사하기](복사 후 자동으로 닫힘) [닫기] */
function showReport(text) {
  const wrap = document.createElement("div");
  wrap.className = "modal";
  wrap.innerHTML = `<div class="modal-card" role="dialog" aria-modal="true" aria-label="경기 결과 보고">
      <pre class="report-text" id="reportText"></pre>
      <div class="btn-row">
        <button class="btn" type="button" id="reportCopy">복사하기</button>
        <button class="btn ghost" type="button" id="reportClose">닫기</button>
      </div>
    </div>`;
  wrap.querySelector("#reportText").textContent = text;
  document.body.appendChild(wrap);
  lockScroll();
  const close = () => { wrap.remove(); unlockScroll(); window.removeEventListener("hashchange", close); };
  wrap.addEventListener("click", (e) => { if (e.target === wrap) close(); }); // 바깥을 누르면 닫기
  wrap.querySelector("#reportClose").onclick = close;
  window.addEventListener("hashchange", close);
  wrap.querySelector("#reportCopy").onclick = async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {}
    if (!ok) { // 예전 브라우저: 숨긴 입력칸에 넣고 복사
      const ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
      try { ok = document.execCommand("copy"); } catch {}
      ta.remove();
    }
    toast(ok ? "복사되었습니다." : "복사하지 못했습니다. 글을 길게 눌러 직접 복사해 주세요.");
    if (ok) close(); // 복사되면 팝업 자동으로 닫기 (실패하면 직접 복사할 수 있게 그대로 둠)
  };
}

async function loadRecords(memberId) {
  const body = $("#recBody");
  // 모든 탭은 화면의 날짜 칸 값 그대로 조회 (오늘 탭은 시작일 = 종료일)
  const q = new URLSearchParams({ period: "custom" });
  if (memberId) q.set("member", memberId);
  if (recState.period === "today") {
    q.set("from", recState.day || todayYmd()); q.set("to", recState.day || todayYmd());
  } else {
    if (!recState.from || !recState.to) { body.innerHTML = `<p class="msg">시작일과 종료일을 입력해 주세요.</p>`; return; }
    if (recState.from > recState.to) { body.innerHTML = `<p class="msg">시작일이 종료일보다 늦습니다.</p>`; return; }
    q.set("from", recState.from); q.set("to", recState.to);
  }
  body.innerHTML = `<p class="muted">불러오는 중…</p>`;
  try {
    // '오늘' 탭: 그날 이 회원이 나온 경기 점수 리스트도 함께 가져옴
    const day = recState.day || todayYmd();
    const [s, dayList] = await Promise.all([
      api("/stats?" + q),
      recState.period === "today" ? api(`/matches/day?date=${encodeURIComponent(day)}&member=${encodeURIComponent(memberId)}`) : null,
    ]);
    $("#recTitle").textContent = `${s.member.name} 님의 경기기록`;
    body.innerHTML = statsHtml(s, { selfLabel: s.member.name, linkable: true });
    if (dayList) {
      // 점수입력 페이지와 같은 경기 줄을 [파트너] 앞에 표시
      const section = document.createElement("section");
      section.className = "stat-group stat-section day-list";
      section.innerHTML = `<h3>경기 점수 <span class="sec-count">${dayList.matches.length}경기</span></h3>${
        dayList.matches.length ? dayMatchesHtml(dayList.matches, s.member.id) : '<p class="empty">이 날 경기가 없습니다.</p>'}`;
      body.querySelector(".stat-section")?.before(section);
      analysisButton(section);
      if (auth.isAdmin) {
        loadMembers().catch(() => {});
        setupSavedRowEdit(section, dayList.matches, { adminOnly: true, onDone: () => loadRecords(memberId) });
      }
    }
    body.querySelectorAll("tr[data-member]").forEach((tr) => {
      tr.onclick = () => go(recordsHref(tr.dataset.member));
    });
  } catch (err) {
    body.innerHTML = `<p class="msg">${esc(err.message)}</p>`;
  }
}

/* =================================================================== */
/* 랭킹                                                                 */
/* =================================================================== */
const PERIOD_LABELS = { q1: "1분기", q2: "2분기", q3: "3분기", q4: "4분기", h1: "상반기", h2: "하반기", all: "전체" };
const rankState = { year: null, period: null, firstYear: null };

function viewRanking(view) {
  const now = new Date();
  if (!rankState.year) rankState.year = now.getFullYear();
  if (!rankState.period) rankState.period = "q" + (Math.floor(now.getMonth() / 3) + 1); // 기본값: 올해 현재 분기
  const thisYear = now.getFullYear();
  const firstYear = Math.min(rankState.firstYear ?? thisYear, rankState.year, thisYear);
  const years = [];
  for (let y = thisYear; y >= firstYear; y--) years.push(y);
  view.innerHTML = `
    <div class="card">
      <h1>랭킹</h1>
      <div class="rank-filter">
        <select class="inp" id="rkYear" aria-label="년도">${years.map((y) => `<option value="${y}"${y === rankState.year ? " selected" : ""}>${y}년</option>`).join("")}</select>
        <select class="inp" id="rkPeriod" aria-label="기간">
          <optgroup label="분기">${["q1", "q2", "q3", "q4"].map((k) => `<option value="${k}"${k === rankState.period ? " selected" : ""}>${PERIOD_LABELS[k]}</option>`).join("")}</optgroup>
          <optgroup label="반기">${["h1", "h2"].map((k) => `<option value="${k}"${k === rankState.period ? " selected" : ""}>${PERIOD_LABELS[k]}</option>`).join("")}</optgroup>
          <option value="all"${rankState.period === "all" ? " selected" : ""}>전체</option>
        </select>
      </div>
      <p class="small muted num" id="rkRange" style="margin:0"></p>
      <div id="rkBody"><p class="muted">불러오는 중…</p></div>
    </div>`;
  $("#rkYear").onchange = (e) => { rankState.year = Number(e.target.value); loadRanking(); };
  $("#rkPeriod").onchange = (e) => { rankState.period = e.target.value; loadRanking(); };
  loadRanking(view);
}

async function loadRanking(view) {
  const body = $("#rkBody");
  body.innerHTML = `<p class="muted">불러오는 중…</p>`;
  try {
    const r = await api(`/ranking?year=${rankState.year}&period=${rankState.period}`);
    // 데이터가 있는 가장 오래된 년도까지 년도 목록을 넓힘
    if (view && r.firstYear < (rankState.firstYear ?? r.thisYear)) { rankState.firstYear = r.firstYear; return viewRanking(view); }
    rankState.firstYear = r.firstYear;
    const md = (ymd) => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}`;
    $("#rkRange").textContent = `${r.from} ~ ${r.to}${r.previous.date ? ` · 순위 변동은 마지막 경기일(${md(r.previous.lastDay)})의 전일 대비` : ""}`;
    const myId = auth.me?.id;
    const change = (c) => c > 0 ? `<span class="rk-up" title="${c}계단 상승">▲<small>${c}</small></span>`
      : c < 0 ? `<span class="rk-down" title="${-c}계단 하락">▼<small>${-c}</small></span>`
      : ""; // 변동 없음·비교 불가는 표시 없음
    body.innerHTML = `
      <div class="tbl-wrap">
        <table class="stat-table rank-table">
          <thead><tr><th class="rk">랭킹</th><th class="nm">이름</th><th class="w">승</th><th class="l">패</th><th class="rate">승률</th><th class="pt">승점</th></tr></thead>
          <tbody>${r.rows.map((x) => `
            <tr class="link ${x.id === myId ? "mine " : ""}${x.games ? "" : "no-games"}" data-member="${x.id}">
              <td class="rk num"><span class="rk-num">${change(x.change)}${x.rank ?? "–"}</span></td>
              <td class="nm"><span class="nm-row"><span class="nm-t">${esc(x.name)}</span>${x.id === myId ? '<span class="me-tag">나</span>' : ""}</span></td>
              <td class="w">${x.w}</td><td class="l">${x.l}</td>
              <td class="rate">${pct(x.w, x.l, x.d)}</td><td class="pt num">${x.points}</td>
            </tr>`).join("")}
          </tbody>
        </table>
      </div>
      <ul class="rank-notes small muted">
        <li>승점: 승 +2, 패 −1</li>
        <li>승점이 같으면 승이 많은 순, 승도 같으면 패가 적은 순</li>
        <li>승률 = 승 ÷ (승+패+무)</li>
        <li>▲ 마지막 경기일의 전일보다 순위 상승(빨강) ▼ 하락(파랑)</li>
        <li>이 기간에 경기가 없는 회원은 순위 없이 아래에 표시됩니다.</li>
      </ul>`;
    // 선수 행을 누르면 그 선수의 경기기록(나면 내경기기록)으로 이동 — 기본 탭(분기)으로
    body.querySelectorAll("tr[data-member]").forEach((tr) => {
      tr.onclick = () => { recDefault(); go(recordsHref(tr.dataset.member)); };
    });
  } catch (err) {
    body.innerHTML = `<p class="msg">${esc(err.message)}</p>`;
  }
}

/* =================================================================== */
/* 당겨서 새로고침 (휴대폰에서 화면 맨 위에서 아래로 끌어내리면 현재 화면을 다시 불러옴) */
/* 홈 화면에 추가한 앱 모드에서도 동작하도록 직접 구현합니다.                         */
/* =================================================================== */
(function pullToRefresh() {
  const ptr = $("#ptr"), text = $("#ptrText");
  const THRESHOLD = 70, MAX = 110;
  let startY = null, dist = 0, busy = false, startX = 0;

  const setPull = (d) => {
    ptr.style.transform = `translate(-50%, ${d - 50}px)`;
    ptr.style.opacity = String(Math.min(1, d / THRESHOLD));
    ptr.querySelector(".ptr-ball").style.transform = `rotate(${d * 4}deg)`;
    text.textContent = d >= THRESHOLD ? "놓으면 새로고침" : "당겨서 새로고침";
  };
  const reset = () => {
    ptr.classList.add("ptr-back");
    setPull(0);
    setTimeout(() => ptr.classList.remove("ptr-back", "ptr-loading"), 250);
  };

  document.addEventListener("touchstart", (e) => {
    // 맨 위에 있을 때만, 메뉴·목록이 열려 있지 않을 때만 시작
    if (busy || window.scrollY > 0 || e.touches.length !== 1 || !$("#menu").hidden || $(".modal") || e.target.closest(".ac-list, select")) { startY = null; return; } // 팝업이 떠 있으면 안 함
    startY = e.touches[0].clientY; startX = e.touches[0].clientX; dist = 0;
  }, { passive: true });

  document.addEventListener("touchmove", (e) => {
    if (startY == null) return;
    const dy = e.touches[0].clientY - startY;
    // 옆으로 미는 동작(날짜 넘기기)이면 새로고침은 취소
    if (!dist && Math.abs(e.touches[0].clientX - startX) > Math.abs(dy)) { startY = null; return; }
    if (dy <= 0 || window.scrollY > 0) { if (dist) { dist = 0; setPull(0); } return; }
    dist = Math.min(MAX, dy * 0.5); // 손가락 이동의 절반만큼 내려옴
    setPull(dist);
    if (e.cancelable) e.preventDefault(); // 브라우저 기본 스크롤 대신 새로고침 표시
  }, { passive: false });

  document.addEventListener("touchend", async () => {
    if (startY == null) return;
    startY = null;
    if (dist < THRESHOLD) { reset(); return; }
    busy = true;
    ptr.classList.add("ptr-loading");
    text.textContent = "새로고침 중…";
    setPull(THRESHOLD);
    try { if (auth.token && !auth.isGuest) await loadMembers().catch(() => {}); render(); } finally {
      setTimeout(() => { busy = false; reset(); }, 600);
    }
  });
})();

/* ---------- 경기기록: 화면을 좌우로 밀어 날짜 이동 ----------
 * 오른쪽으로 밀면 전날, 왼쪽으로 밀면 다음날 (사진 넘기듯). 날짜 버튼이 있는 화면에서만 동작.
 * 화면 가장자리에서 시작한 밀기는 아이폰 '뒤로 가기' 동작과 겹치지 않도록 무시합니다.
 */
(() => {
  let sx = null, sy = 0, st = 0;
  document.addEventListener("touchstart", (e) => {
    sx = null;
    if (e.touches.length !== 1 || !$("#menu").hidden || !$(".day-nav") || $(".modal")) return; // 팝업이 떠 있으면 안 함
    if (e.target.closest("input, select, button, .ac-list")) return;
    const t = e.touches[0];
    if (t.clientX < 24 || t.clientX > window.innerWidth - 24) return;
    sx = t.clientX; sy = t.clientY; st = Date.now();
  }, { passive: true });
  document.addEventListener("touchend", (e) => {
    if (sx == null) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - sx, dy = t.clientY - sy;
    sx = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 2 || Date.now() - st > 800) return;
    const btn = $(`.day-nav [data-step="${dx > 0 ? -1 : 1}"]`);
    if (!btn || btn.disabled) return;
    const card = btn.closest(".card");
    card.classList.remove("swipe-prev", "swipe-next");
    void card.offsetWidth; // 애니메이션 다시 시작
    card.classList.add(dx > 0 ? "swipe-prev" : "swipe-next");
    btn.click();
  }, { passive: true });
})();

/* =================================================================== */
/* 대진표생성 (관리자·개발자)                                             */
/* =================================================================== */
const GROUP_NAMES = ["A", "B", "C", "D"];
// 1단계(설정) → [적용] → 2단계(그룹별 참가자·시드·남녀 지정 → [대진표 생성])
const bnState = {
  type: "doubles", groups: 2, mode: "individual", perPlayer: 4,
  step: 1, current: 0, genderSplit: [false, false, false], // 그룹별 남녀 구분
  assign: new Map(), gender: new Map(), seed: new Set(), // 회원 id → 그룹 번호 / "M"|"F" / 시드
  teamOrder: { R: [], B: [] }, teamSize: 6, // 팀전: 팀별 회원 id 순서(= 실력 순번 1, 2, 3…), 팀 당 인원수
  bracketId: null, made: new Set(), filter: "",
};
const NOT_YET = { type: "해당 게임 방식은 아직 지원되지 않습니다.", mode: "해당 게임 방식은 아직 지원되지 않습니다.", per: "해당 게임 수는 아직 지원되지 않습니다.", groups: "해당 설정은 아직 지원되지 않습니다." };
// 남녀 구분 없을 때 그룹 인원별 시드 인원 (서버 규칙과 같음)
const SEEDS_BY_SIZE = { 5: 0, 6: 2, 7: 2, 8: 2, 9: 3, 10: 3, 11: 4 };

async function viewBracketNew(view) {
  if (!auth.isAdmin) { toast("대진표 생성은 관리자만 할 수 있습니다."); go("#/bracket"); return; }
  view.innerHTML = `<div class="card"><p class="muted">불러오는 중…</p></div>`;
  try { await loadMembers(); } catch (err) { view.innerHTML = `<div class="card"><p class="msg">${esc(err.message)}</p></div>`; return; }
  const usable = new Set(members.filter((m) => m.grade !== "게스트" || m.seen_today).map((m) => m.id));
  [...bnState.assign.keys()].forEach((id) => { if (!usable.has(id)) bnState.assign.delete(id); });
  view.innerHTML = `
    <div class="card bn">
      <h1>대진표 생성</h1>
      <div class="field">
        <div class="tabs" id="bnType">${[["singles", "단식"], ["doubles", "복식"]].map(([k, l]) => `<button type="button" data-v="${k}">${l}</button>`).join("")}</div></div>
      <div class="field"><label>그룹 개수</label>
        <div class="tabs" id="bnGroups">${[1, 2, 3].map((n) => `<button type="button" data-v="${n}">${n}</button>`).join("")}</div></div>
      <div class="field"><label>게임 방식</label>
        <div class="tabs" id="bnMode">${[["individual", "개인전"], ["team", "팀전"]].map(([k, l]) => `<button type="button" data-v="${k}">${l}</button>`).join("")}</div></div>
      <div class="field" id="bnTeamSizeField"${bnState.mode === "team" ? "" : " hidden"}><label for="bnTeamSize">팀 당 인원수</label>
        <select class="inp" id="bnTeamSize">${Array.from({ length: 10 }, (_, i) => i + 6).map((n) =>
          `<option value="${n}"${n === bnState.teamSize ? " selected" : ""}>${n}명</option>`).join("")}</select></div>
      <div class="field"><label for="bnPer">인당 게임 수</label>
        <select class="inp" id="bnPer">${[3, 4, 5].map((n) => `<option value="${n}"${n === bnState.perPlayer ? " selected" : ""}>${n}게임</option>`).join("")}</select></div>
      <button class="btn" type="button" id="bnNext">적용</button>
      <div id="bnStep2" class="bn-step2" hidden></div>
    </div>`;

  // ---- 1단계: 설정 (지원하지 않는 값은 안내 후 되돌림) ----
  const reset = () => { bnState.step = 1; bnState.bracketId = null; bnState.made.clear(); drawStep2(); };
  const seg = (id, key, parse, ok) => $("#" + id).querySelectorAll("button").forEach((b) => {
    b.onclick = () => {
      const v = parse(b.dataset.v);
      if (ok && !ok(v)) { toast(NOT_YET[key] || NOT_YET.mode); paint(); return; }
      if (bnState[key] === v) return;
      bnState[key] = v;
      if (key === "mode") bnState.groups = v === "team" ? 1 : 2; // 팀전은 그룹 1개, 개인전으로 돌아오면 기본값 2
      if (key === "groups") bnState.assign.forEach((g, mid) => { if (g >= v) bnState.assign.delete(mid); });
      reset(); paint();
    };
  });
  seg("bnType", "type", String, (v) => v === "doubles");
  seg("bnGroups", "groups", Number, (v) => bnState.mode !== "team" || v === 1); // 팀전은 1그룹만
  seg("bnMode", "mode", String);
  // 팀 당 인원수 (팀전일 때만 보임). 참가자 선택 중이면 요약만 다시 그림
  $("#bnTeamSize").onchange = (e) => { bnState.teamSize = Number(e.target.value); if (bnState.step === 2 && bnState.mode === "team") drawTeamSummary(); };
  $("#bnPer").onchange = (e) => {
    const v = Number(e.target.value);
    if (![3, 4, 5].includes(v)) { toast(NOT_YET.per); e.target.value = String(bnState.perPlayer); return; } // 3·4·5게임 지원
    bnState.perPlayer = v;
  };
  $("#bnNext").onclick = () => {
    bnState.step = 2; bnState.bracketId = null; bnState.made.clear(); bnState.current = 0;
    bnState.genderSplit = [false, false, false]; // 그룹별 남여 구분은 기본 OFF
    drawStep2();
    $("#bnStep2").scrollIntoView({ behavior: "smooth", block: "start" });
  };
  function paint() {
    [["bnType", "type"], ["bnGroups", "groups"], ["bnMode", "mode"]].forEach(([id, key]) =>
      $("#" + id).querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(String(bnState[key]) === b.dataset.v))));
    $("#bnTeamSizeField").hidden = bnState.mode !== "team"; // 팀전 → 보임, 개인전 → 숨김
  }

  // ---- 2단계: 그룹별 참가자 ----
  const groupMembers = (g) => members.filter((m) => bnState.assign.get(m.id) === g);
  function drawStep2() {
    const box = $("#bnStep2");
    if (bnState.step !== 2) { box.hidden = true; box.innerHTML = ""; return; }
    box.hidden = false;
    const g = bnState.current, gs = bnState.genderSplit[g];
    if (bnState.mode === "team") return drawTeamStep2(box);
    box.innerHTML = `
      ${bnState.groups > 1 ? `<div class="field"><label for="bnGroupSel">그룹</label>
        <select class="inp" id="bnGroupSel">${GROUP_NAMES.slice(0, bnState.groups).map((n, i) =>
          `<option value="${i}"${i === g ? " selected" : ""}>${n} 그룹${bnState.made.has(i) ? " (생성됨)" : ""}</option>`).join("")}</select></div>` : ""}
      <label class="check bn-check"><input type="checkbox" id="bnGender"${gs ? " checked" : ""}> 남여 구분</label>
      <div class="bn-summary" id="bnSummary"></div>
      <input class="inp" id="bnFilter" placeholder="이름 찾기" autocomplete="off" value="${esc(bnState.filter)}">
      <ul class="bn-list${gs ? " gender" : ""}" id="bnList"></ul>
      <p class="msg" id="bnMsg"></p>
      <button class="btn" type="button" id="bnCreate">대진표 생성</button>`;
    $("#bnGroupSel") && ($("#bnGroupSel").onchange = (e) => { bnState.current = Number(e.target.value); drawStep2(); });
    $("#bnGender").onchange = (e) => { bnState.genderSplit[g] = e.target.checked; drawStep2(); };
    $("#bnFilter").oninput = (e) => { bnState.filter = e.target.value; drawList(); };
    $("#bnList").onclick = (e) => {
      const li = e.target.closest("li[data-id]");
      const b = e.target.closest("button");
      if (!li || !b) return;
      const id = Number(li.dataset.id);
      if (b.dataset.g != null) { // 그룹: 같은 그룹을 다시 누르면 해제
        const gg = Number(b.dataset.g);
        if (bnState.assign.get(id) === gg) bnState.assign.delete(id); else bnState.assign.set(id, gg);
      } else if (b.dataset.sex) { // 남/여: 같은 것을 다시 누르면 해제
        bnState.gender.get(id) === b.dataset.sex ? bnState.gender.delete(id) : bnState.gender.set(id, b.dataset.sex);
      } else if (b.dataset.seed != null) {
        bnState.seed.has(id) ? bnState.seed.delete(id) : bnState.seed.add(id);
      }
      drawList(); drawSummary();
    };
    $("#bnCreate").onclick = create;
    drawList(); drawSummary();
  }
  function drawList() {
    const list = $("#bnList"); if (!list) return;
    const gs = bnState.genderSplit[bnState.current];
    const q = bnState.filter.trim().toLowerCase(), qj = toJamo(q);
    const shown = members
      .filter((m) => m.grade !== "게스트" || m.seen_today) // 게스트는 오늘 접속한 사람만
      .filter((m) => !q || toJamo(m.name.toLowerCase()).includes(qj) || initials(m.name).includes(q));
    const cur = bnState.current;
    // 지금 설정 중인 그룹의 회원·미배정 회원을 위에, 다른 그룹 회원은 아래에 흐리게 (그 그룹에서만 바꿀 수 있음)
    const order = (m) => { const g = bnState.assign.get(m.id); return g == null || g === cur ? 0 : 1; };
    list.innerHTML = [...shown].sort((a, b) => order(a) - order(b)).map((m) => {
      const g = bnState.assign.get(m.id), sex = bnState.gender.get(m.id), seed = bnState.seed.has(m.id);
      if (g != null && g !== cur) {
        return `<li data-id="${m.id}" class="other"><span class="nm">${esc(m.name)}${m.grade === "게스트" ? GRADE_TAG["게스트"] : ""}</span>
          <span class="bn-other">${GROUP_NAMES[g]} 그룹</span></li>`;
      }
      const inGroup = g === cur;
      return `<li data-id="${m.id}" class="${inGroup ? "picked here" : ""}">
        <span class="nm">${esc(m.name)}${m.grade === "게스트" ? GRADE_TAG["게스트"] : ""}</span>
        <span class="bn-ctl">
          <button type="button" class="bn-grp" data-g="${cur}" aria-pressed="${inGroup}" aria-label="${esc(m.name)} ${GROUP_NAMES[cur]} 그룹">${GROUP_NAMES[cur]}<small>그룹</small></button>
          ${gs ? `<span class="bn-sex">${["M", "F"].map((x) => `<button type="button" data-sex="${x}" class="${x === "M" ? "m" : "f"}" aria-pressed="${sex === x}" aria-label="${esc(m.name)} ${x === "M" ? "남" : "여"}">${x}</button>`).join("")}</span>` : ""}
          ${!gs ? `<span><button type="button" class="bn-seed" data-seed="1" aria-pressed="${seed}" aria-label="${esc(m.name)} 시드" title="시드">S</button></span>` : ""}
        </span>
      </li>`;
    }).join("") || `<li class="empty">찾는 이름이 없습니다.</li>`;
  }
  function drawSummary() {
    const box = $("#bnSummary"); if (!box) return;
    const g = bnState.current, list = groupMembers(g), gs = bnState.genderSplit[g];
    let info;
    if (gs) {
      const mN = list.filter((m) => bnState.gender.get(m.id) === "M").length, fN = list.filter((m) => bnState.gender.get(m.id) === "F").length;
      info = `M ${mN}명 · F ${fN}명${list.length - mN - fN ? ` · 미지정 ${list.length - mN - fN}명` : ""}`;
    } else {
      const need = SEEDS_BY_SIZE[list.length], have = list.filter((m) => bnState.seed.has(m.id)).length;
      info = `시드 ${have}명${need != null ? ` / 필요 ${need}명` : ""}`;
    }
    box.innerHTML = `<div class="bn-sum"><b>${GROUP_NAMES[g]} 그룹</b> <span class="muted">${list.length}명 · ${info}</span>
      <span class="bn-names">${list.map((m) => esc(m.name) + [gs && bnState.gender.get(m.id), !gs && bnState.seed.has(m.id) && "S"].filter(Boolean).map((x) => `(${x})`).join("")).join(", ") || '<span class="muted">—</span>'}</span></div>`;
  }
  async function create() {
    const g = bnState.current, list = groupMembers(g), gs = bnState.genderSplit[g];
    const msg = $("#bnMsg"); msg.textContent = "";
    if (gs && list.some((m) => !bnState.gender.get(m.id))) { msg.textContent = "남여 구분: 모든 참가자의 M/F를 지정해 주세요."; return; }
    const btn = $("#bnCreate"); btn.disabled = true;
    try {
      const r = await api("/brackets/group", { method: "POST", body: {
        bracketId: bnState.bracketId, type: bnState.type, mode: bnState.mode, perPlayer: bnState.perPlayer,
        groupCount: bnState.groups, groupNo: g, genderSplit: gs,
        players: list.map((m) => ({ id: m.id, gender: bnState.gender.get(m.id) || null, seed: bnState.seed.has(m.id) })),
      } });
      bnState.bracketId = r.bracketId; bnState.made.add(g);
      toast(`${GROUP_NAMES[g]} 그룹 대진표를 생성했습니다. (${r.games}경기)`);
      const next = [...Array(bnState.groups).keys()].find((i) => !bnState.made.has(i));
      // 아직 만들지 않은 그룹이 있으면 이 페이지에 남아 다음 그룹으로, 모든 그룹을 만들었으면 대진표 페이지로
      if (next != null) { bnState.current = next; drawStep2(); return; }
      bnState.step = 1; bnState.bracketId = null; bnState.made.clear(); // 다음에 들어오면 처음부터
      go("#/bracket");
    } catch (err) { msg.textContent = err.message; btn.disabled = false; }
  }
  /* ---- 팀전: 회원마다 R팀/B팀, 팀 안 순번(실력순). 팀 당 인원수는 1단계(게임 방식 아래)에서 고름 ---- */
  const teamOf = (id) => (bnState.teamOrder.R.includes(id) ? "R" : bnState.teamOrder.B.includes(id) ? "B" : null);
  // 팀전 목록: 회원(게스트는 오늘 접속한 사람만) + 맨 끝에 조커
  const usableMembers = () => [...members.filter((m) => m.grade !== "게스트" || m.seen_today), ...(jokerMember ? [jokerMember] : [])];
  function drawTeamStep2(box) {
    // 목록에서 사라진 회원(오늘 접속 안 한 게스트 등)은 팀에서 뺌
    const ok = new Set(usableMembers().map((m) => m.id));
    ["R", "B"].forEach((t) => { bnState.teamOrder[t] = bnState.teamOrder[t].filter((id) => ok.has(id)); });
    box.innerHTML = `
      <p class="bn-hint">대진표는 실력 순 번호 부여로 가정하여 생성됩니다.</p>
      <div class="bn-summary" id="bnSummary"></div>
      <input class="inp" id="bnFilter" placeholder="이름 찾기" autocomplete="off" value="${esc(bnState.filter)}">
      <ul class="bn-list team" id="bnList"></ul>
      <p class="msg" id="bnMsg"></p>
      <button class="btn" type="button" id="bnCreate">대진표 생성</button>`;
    $("#bnFilter").oninput = (e) => { bnState.filter = e.target.value; drawTeamList(); };
    $("#bnList").onclick = (e) => {
      const b = e.target.closest("button[data-team]"), li = e.target.closest("li[data-id]");
      if (!b || !li) return;
      const id = Number(li.dataset.id), t = b.dataset.team, cur = teamOf(id);
      if (cur) bnState.teamOrder[cur] = bnState.teamOrder[cur].filter((x) => x !== id); // 빠지면 뒤 번호가 하나씩 당겨짐
      if (cur !== t) { // 다른 팀 또는 새로 선택 → 그 팀의 마지막 번호
        if (bnState.teamOrder[t].length >= bnState.teamSize) {
          if (cur) bnState.teamOrder[cur].push(id); // 되돌림
          toast(`${t}팀은 ${bnState.teamSize}명까지 선택할 수 있습니다.`);
        } else bnState.teamOrder[t].push(id);
      }
      drawTeamList(); drawTeamSummary();
    };
    // 순번 변경: 그 자리에 끼워 넣고, 겹치는 번호는 하나씩 밀림
    $("#bnList").onchange = (e) => {
      const sel = e.target.closest("select[data-num]"); if (!sel) return;
      const id = Number(sel.dataset.num), t = teamOf(id); if (!t) return;
      const order = bnState.teamOrder[t].filter((x) => x !== id);
      order.splice(Number(sel.value) - 1, 0, id);
      bnState.teamOrder[t] = order;
      drawTeamList(); drawTeamSummary();
    };
    $("#bnCreate").onclick = createTeam;
    drawTeamList(); drawTeamSummary();
  }
  function drawTeamList() {
    const list = $("#bnList"); if (!list) return;
    const q = bnState.filter.trim().toLowerCase(), qj = toJamo(q);
    const shown = usableMembers().filter((m) => !q || toJamo(m.name.toLowerCase()).includes(qj) || initials(m.name).includes(q) || (m.joker && "jk".includes(q)));
    list.innerHTML = shown.map((m) => {
      const t = teamOf(m.id), n = t ? bnState.teamOrder[t].indexOf(m.id) + 1 : 0, size = t ? bnState.teamOrder[t].length : 0;
      return `<li data-id="${m.id}" class="${t ? "picked team-" + t.toLowerCase() : ""}">
        <span class="nm">${esc(m.name)}${m.joker ? ` ${JK_TAG}` : m.grade === "게스트" ? GRADE_TAG["게스트"] : ""}</span>
        <span class="bn-ctl">
          <span class="bn-team">${[["R", "레드"], ["B", "블루"]].map(([x, l]) =>
            `<button type="button" data-team="${x}" class="${x === "R" ? "r" : "b"}" aria-pressed="${t === x}" aria-label="${esc(m.name)} ${l}팀">${x}<small>팀</small></button>`).join("")}</span>
          <span><select class="bn-num ${t ? t.toLowerCase() : ""}" data-num="${m.id}" aria-label="${esc(m.name)} 팀 안 순번"${t ? "" : " disabled"}>${t
            ? Array.from({ length: size }, (_, i) => `<option value="${i + 1}"${i + 1 === n ? " selected" : ""}>${"123456789ABCDEF"[i]}</option>`).join("")
            : `<option>-</option>`}</select></span>
        </span>
      </li>`;
    }).join("") || `<li class="empty">찾는 이름이 없습니다.</li>`;
  }
  function drawTeamSummary() {
    const box = $("#bnSummary"); if (!box) return;
    const name = (id) => esc(usableMembers().find((m) => m.id === id)?.name ?? "");
    box.innerHTML = ["R", "B"].map((t) => {
      const ids = bnState.teamOrder[t];
      return `<div class="bn-sum"><b class="${t === "R" ? "t-r" : "t-b"}">${t}팀</b> <span class="muted">${ids.length}/${bnState.teamSize}명</span>
        <span class="bn-names">${ids.map((id) => name(id)).join(", ") || '<span class="muted">—</span>'}</span></div>`;
    }).join("");
  }
  async function createTeam() {
    const msg = $("#bnMsg"); msg.textContent = "";
    for (const t of ["R", "B"]) {
      if (bnState.teamOrder[t].length !== bnState.teamSize) {
        msg.textContent = `${t}팀을 ${bnState.teamSize}명 선택해 주세요. (지금 ${bnState.teamOrder[t].length}명)`; return;
      }
    }
    const btn = $("#bnCreate"); btn.disabled = true;
    try {
      const r = await api("/brackets/group", { method: "POST", body: {
        bracketId: null, type: bnState.type, mode: "team", perPlayer: bnState.perPlayer, groupCount: 1, groupNo: 0, genderSplit: false,
        players: ["R", "B"].flatMap((t) => bnState.teamOrder[t].map((id, i) => ({ id, team: t, rank: i + 1 }))),
      } });
      toast(`팀전 대진표를 생성했습니다. (${r.games}경기)`);
      go("#/bracket");
    } catch (err) { msg.textContent = err.message; btn.disabled = false; }
  }
  paint(); drawStep2();
}

/* =================================================================== */
/* 대진표                                                               */
/* =================================================================== */
let bracketTimer = null;
async function viewBracket(view) {
  clearInterval(bracketTimer);
  view.innerHTML = `<div class="card"><h1>대진표</h1><div id="bkBody"><p class="muted">불러오는 중…</p></div></div>`;
  await loadBracket();
  // 다른 사람이 입력한 결과도 보이도록 20초마다 새로 고침 (결과 입력 중이거나 다른 화면이면 멈춤)
  bracketTimer = setInterval(() => {
    if (currentRoute().name !== "bracket") { clearInterval(bracketTimer); return; }
    if (document.hidden || $(".bk-editor")) return;
    loadBracket(true);
  }, 20000);
}

async function loadBracket(quiet = false) {
  const body = $("#bkBody");
  if (!body) return;
  let data;
  try { data = await api("/brackets/latest"); } catch (err) { if (!quiet) body.innerHTML = `<p class="msg">${esc(err.message)}</p>`; return; }
  if (!data.bracket) {
    body.innerHTML = `<p class="empty">아직 생성된 대진표가 없습니다.</p>${auth.isAdmin ? '<a class="btn" href="#/bracket-new">대진표 생성</a>' : ""}`;
    return;
  }
  const b = data.bracket, myId = auth.me?.id;
  const typeLabel = b.type === "singles" ? "단식" : "복식", modeLabel = b.mode === "team" ? "팀전" : "개인전";
  body.innerHTML = `
    <p class="small muted bk-meta">${esc(b.createdAt.slice(0, 16))} 생성 · ${typeLabel} · ${modeLabel}${b.perPlayer ? ` · 인당 ${b.perPlayer}게임` : ""}${b.createdBy ? ` · ${esc(b.createdBy)}` : ""}</p>
    <div class="bk-groups">${data.groups.map((g) => groupHtml(g, b, myId)).join("")}</div>`;
  body._data = data;
  body.querySelectorAll(".bk-game.editable").forEach((row) => { row.onclick = () => openEditor(row, data); });
}

const TEAM_KEY = { 1: "R", 2: "B" };
// 조커(팀전용 가상 회원): 대진표에는 JK로 표시. 실제로는 같은 팀 회원 중 가능한 사람이 대신 경기
const JK_TAG = `<b class="bk-jk" title="조커: 같은 팀 회원 중 가능한 사람이 대신 경기">JK</b>`;
function groupHtml(g, b, myId) {
  const done = g.games.filter((x) => x.done).length;
  const chip = (p) => (p.code
    ? `<b class="bk-code${p.gender === "F" ? " f" : p.gender === "M" ? " m" : /^R[\dA-F]/.test(p.code) ? " r" : /^B[\dA-F]/.test(p.code) ? " b" : ""}">${esc(p.code)}</b>` : "");
  const teamGame = b.mode === "team";
  // 팀전: 레드/블루 두 줄로 참가자, 그리고 팀 점수(이긴 경기 수)
  const teams = teamGame
    ? ["R", "B"].map((t) => `<span class="bk-team-line"><b class="${t === "R" ? "t-r" : "t-b"}">${t}팀</b> ${g.players.filter((p) => TEAM_KEY[p.team] === t)
        .map((p) => `<span class="nowrap">${p.joker ? JK_TAG : esc(p.name)}</span>`).join(", ")}</span>`).join("")
    : g.players.map((p) => `${chip(p)}${esc(p.name)}${p.seed ? "(S)" : ""}`).join(", ");
  let score = "";
  if (teamGame) {
    // 팀전 경기는 항상 왼쪽(A) = 레드, 오른쪽(B) = 블루
    const t = { R: 0, B: 0, D: 0 };
    g.games.filter((x) => x.done).forEach((x) => { if (x.winner === "D") t.D++; else t[x.winner === "A" ? "R" : "B"]++; });
    score = `<p class="bk-score"><b class="t-r">R팀 ${t.R}승</b> <span class="muted">:</span> <b class="t-b">B팀 ${t.B}승</b>${t.D ? ` <span class="muted">· 무 ${t.D}</span>` : ""}</p>`;
  }
  if (!g.games.length) {
    return `<section class="stat-group stat-section bk-group"><h3>${g.name} 그룹</h3><p class="empty">아직 대진표가 생성되지 않았습니다.</p></section>`;
  }
  return `<section class="stat-group stat-section bk-group">
    <h3>${teamGame ? "레드팀 vs 블루팀" : `${g.name} 그룹`} <span class="sec-count">진행 ${done}/${g.games.length}</span></h3>
    <p class="small muted bk-players">${teams}</p>${score}
    <div class="${b.type} day-matches"><div class="rows">${g.games.map((x) => bracketRowHtml(x, myId)).join("")}</div></div>
    ${standingsHtml(g, b)}
  </section>`;
}

/* 대진 경기 한 줄: 경기기록의 경기 줄과 같은 모양. 결과 전에는 점수 칸이 비어 있음 */
function bracketRowHtml(x, myId) {
  const cell = (p, cls) => `<div class="cell ${p.id === myId ? "me " : ""}${cls}"><span class="nm">${p.joker ? JK_TAG : esc(p.name)}</span></div>`;
  const a = x.teamA, bb = x.teamB;
  const scA = x.done ? x.scoreA : "", scB = x.done ? x.scoreB : "";
  const clsA = x.done ? (x.winner === "B" ? "l" : "w") : "", clsB = x.done ? (x.winner === "A" ? "l" : "w") : "";
  // 결과 입력·수정은 그 경기에 출전한 회원 또는 관리자만
  const canEdit = !auth.isGuest && (auth.isAdmin || [...a, ...bb].some((p) => p.id === myId)); // 게스트는 보기만
  return `<div class="score-row saved bk-game ${x.done ? "done" : "todo"}${canEdit ? " editable" : ""}" data-gid="${x.id}"${canEdit ? ` role="button" tabindex="0" aria-label="${x.seq}번 경기${x.done ? " 결과 수정" : " 결과 입력"}"` : ""}>
    ${cell(a[0], "c-a1")}${a[1] ? cell(a[1], "c-a2") : ""}
    <div class="cell sc num c-sa ${clsA}">${scA}</div>
    <div class="cell sc num c-sb ${clsB}">${scB}</div>
    ${cell(bb[0], "c-b1")}${bb[1] ? cell(bb[1], "c-b2") : ""}
    <div class="cell c-ct">${x.done ? courtTag(x.court) : ""}</div>
  </div>`;
}

/* 그룹 성적 (완료된 경기 기준, 승점 승+2·패−1 → 승 많은 순 → 패 적은 순) */
function standingsHtml(g, b) {
  const done = g.games.filter((x) => x.done);
  if (!done.length) return "";
  const teamMode = false; // 성적표는 개인별 (팀전도 선수별 승패, 팀 점수는 위에 따로 표시)
  // 조커는 실제 선수가 아니므로 성적표에서 뺌
  const keyOf = (p) => (p.joker ? null : teamMode ? "t" + g.players.find((q) => q.id === p.id)?.team : "p" + p.id);
  const rows = new Map();
  const label = (team) => team.map((p) => esc(p.name)).join("·");
  g.games.forEach((x) => [x.teamA, x.teamB].forEach((team) => {
    const keys = teamMode ? [keyOf(team[0])] : team.map(keyOf);
    keys.forEach((k, i) => {
      if (k == null || rows.has(k)) return;
      const code = g.players.find((q) => q.id === team[i].id)?.code;
      const cls = /^R[\dA-F]/.test(code) ? " r" : /^B[\dA-F]/.test(code) ? " b" : "";
      rows.set(k, { name: teamMode ? label(team) : (b.mode === "team" && code ? `<b class="bk-code${cls}">${esc(code)}</b>` : "") + esc(team[i].name), sort: team[i].name, w: 0, l: 0, d: 0 });
    });
  }));
  done.forEach((x) => [[x.teamA, "A"], [x.teamB, "B"]].forEach(([team, side]) => {
    const keys = teamMode ? [keyOf(team[0])] : team.map(keyOf);
    keys.forEach((k) => { const r = rows.get(k); if (!r) return; if (x.winner === "D") r.d++; else if (x.winner === side) r.w++; else r.l++; });
  }));
  // 랭킹 페이지와 같은 규칙: 승점(승+2·패−1) → 승 많은 순 → 패 적은 순 → 이름 가나다순.
  // 승점·승·패가 모두 같으면 같은 순위. 아직 완료된 경기가 없는 사람(팀)은 순위 없이 맨 아래
  const pts = (r) => r.w * 2 - r.l, games = (r) => r.w + r.l + r.d;
  const list = [...rows.values()].sort((p, q) =>
    (games(q) > 0) - (games(p) > 0) || pts(q) - pts(p) || q.w - p.w || p.l - q.l || (p.sort ?? p.name).localeCompare(q.sort ?? q.name, "ko"));
  let prev = null;
  list.forEach((r, i) => {
    if (!games(r)) { r.rank = null; return; }
    r.rank = prev && pts(prev) === pts(r) && prev.w === r.w && prev.l === r.l ? prev.rank : i + 1;
    prev = r;
  });
  return `<table class="stat-table bk-standings">
    <thead><tr><th>순위</th><th>${teamMode ? "팀" : "이름"}</th><th>승</th><th>패</th><th>승점</th></tr></thead>
    <tbody>${list.map((r) => `<tr${r.rank ? "" : ' class="no-games"'}><td class="rk num">${r.rank ?? "–"}</td><td class="nm">${r.name}</td><td class="w">${r.w}</td><td class="l">${r.l}</td><td class="pt num">${pts(r)}</td></tr>`).join("")}</tbody>
  </table>`;
}

/* 경기 줄을 누르면 바로 아래에 점수 입력칸 (대진표·점수입력 공용)
 * opts: { left, right, court, done, names, onSave(left, right, court, names), onDelete } — left/right는 화면의 왼쪽/오른쪽 점수
 * names: { left: [이름…], right: [이름…], readonly } 를 주면 점수입력 줄과 같은 모양(이름·점수·코트)으로 보여줌.
 *        선수명은 readonly가 아닐 때만(관리자·개발자) 고칠 수 있음 */
function openScoreEditor(row, { left = "", right = "", court, done, names, onSave, onDelete }) {
  const open = $(".bk-editor");
  const same = open && open.previousElementSibling === row;
  open?.remove();
  document.querySelectorAll(".score-row.editing").forEach((r) => r.classList.remove("editing"));
  if (same) return; // 같은 줄을 다시 누르면 닫기
  const opts = (v) => scoreOptions().replace(`value="${v}"`, `value="${v}" selected`);
  const ed = document.createElement("div");
  ed.className = names ? "bk-editor bk-ed-plain" : "bk-editor"; // 점수입력: 입력줄과 같은 폭·모양 (테두리·안쪽 여백 없음)
  const nameIds = names ? [...names.left.map((_, i) => "edL" + (i + 1)), ...names.right.map((_, i) => "edR" + (i + 1))] : [];
  const nameVals = names ? [...names.left, ...names.right] : [];
  const courtSel = (cls) => `<select class="inp${cls}" id="bkCt" aria-label="코트">${COURTS.map((c) => `<option value="${c}"${c === (court || lastCourt()) ? " selected" : ""}>${c}</option>`).join("")}</select>`;
  ed.innerHTML = names
    // 점수입력 줄과 같은 배치: [내 이름][파트너][점수] / [상대1][상대2][점수] / [코트]
    ? `<div class="score-row bk-ed-grid">
        ${names.left.map((n, i) => nameField("edL" + (i + 1), i ? "파트너" : "이름", n, "a" + (i + 1))).join("")}
        <select class="inp c-sa" id="bkSa" aria-label="왼쪽 점수">${opts(left)}</select>
        <select class="inp c-sb" id="bkSb" aria-label="오른쪽 점수">${opts(right)}</select>
        ${names.right.map((n, i) => nameField("edR" + (i + 1), "상대 " + (i + 1), n, "b" + (i + 1))).join("")}
        ${courtSel(" c-ct")}
      </div>`
    : `<div class="bk-ed-row bk-ed-score">
      <select class="inp" id="bkSa" aria-label="왼쪽 점수">${opts(left)}</select>
      <span class="muted">:</span>
      <select class="inp" id="bkSb" aria-label="오른쪽 점수">${opts(right)}</select>
      ${courtSel("")}
    </div>`;
  ed.innerHTML += `
    <div class="bk-ed-row">
      <button class="btn" type="button" id="bkSave">${done ? "수정" : "저장"}</button>
      ${done && onDelete ? '<button class="btn ghost" type="button" id="bkClear">삭제</button>' : ""}
      <button class="btn ghost" type="button" id="bkCancel">취소</button>
    </div>
    <p class="msg" id="bkMsg"></p>`;
  row.after(ed);
  row.classList.add("editing");
  if (names?.readonly) ed.querySelectorAll(".ac input").forEach((el) => { el.readOnly = true; el.tabIndex = -1; el.classList.add("ro"); });
  else ed.querySelectorAll(".ac").forEach(setupNamePicker);
  ed.querySelectorAll(".ac input").forEach((el) => el.addEventListener("input", () => { el.classList.remove("bad"); $("#bkMsg").textContent = ""; }));
  const close = () => { ed.remove(); row.classList.remove("editing"); };
  // [저장]/[취소]/[삭제]: 화면이 전혀 움직이지 않게 — 버튼을 누른 순간 경기 줄이 있던 화면 위치에 그 줄을 고정.
  // 입력칸이 닫히면 아래 경기들이 바로 위로 올라옴. 화면을 다시 그려 줄이 새로 만들어져도 같은 경기(data-gid/data-mid)를 찾아 맞춤.
  // (아이폰 Safari는 내용 높이가 바뀌면 스크롤이 튀는 것을 막아 주지 않아서 직접 맞춤)
  const rowKey = row.dataset.gid ? `[data-gid="${row.dataset.gid}"]` : row.dataset.mid ? `[data-mid="${row.dataset.mid}"]` : null;
  const keepScroll = async (fn) => {
    const top0 = row.getBoundingClientRect().top, y0 = window.scrollY;
    const pin = () => {
      const now = row.isConnected ? row : rowKey && document.querySelector(`.score-row.saved${rowKey}`);
      if (now) window.scrollBy(0, now.getBoundingClientRect().top - top0); // 줄을 누른 순간 위치로
      else window.scrollTo(0, y0); // 줄이 없어진 경우(삭제 등): 스크롤 위치 그대로
    };
    document.activeElement?.blur?.();
    try { return await fn(); } finally {
      pin(); requestAnimationFrame(pin); setTimeout(pin, 150);
    }
  };
  $("#bkCancel").onclick = () => keepScroll(close);
  $("#bkCt").onchange = (e) => store.set("eden.court", e.target.value);
  $("#bkSave").onclick = async () => {
    const sa = $("#bkSa").value, sb = $("#bkSb").value;
    if (sa === "" || sb === "") { $("#bkMsg").textContent = "점수를 선택해 주세요. (0~6)"; return; }
    const err = checkGameScore(Number(sa), Number(sb));
    if (err) { $("#bkMsg").textContent = err; return; }
    let picked;
    if (names && !names.readonly) {
      const known = new Set(members.map((m) => m.name.toLowerCase()));
      const vals = nameIds.map((id) => $("#" + id).value.trim());
      const bad = (i, msg) => { $("#bkMsg").textContent = msg; const el = $("#" + nameIds[i]); el.classList.add("bad"); el.focus(); };
      const empty = vals.findIndex((v) => !v);
      if (empty >= 0) return bad(empty, "선수 이름을 입력해 주세요.");
      const unknown = members.length ? vals.findIndex((v) => !known.has(v.toLowerCase())) : -1;
      if (unknown >= 0) return bad(unknown, `'${vals[unknown]}'은(는) 회원으로 등록되지 않은 이름입니다.`);
      const low = vals.map((v) => v.toLowerCase());
      const dup = low.findIndex((v, i) => low.indexOf(v) !== i);
      if (dup >= 0) return bad(dup, "같은 이름이 두 번 입력되었습니다.");
      const changed = vals.some((v, i) => v.toLowerCase() !== String(nameVals[i]).toLowerCase());
      if (changed) picked = { left: vals.slice(0, names.left.length), right: vals.slice(names.left.length) };
    }
    $("#bkSave").disabled = true;
    try { await keepScroll(() => onSave(Number(sa), Number(sb), $("#bkCt").value, picked)); }
    catch (e) { $("#bkMsg").textContent = e.message; $("#bkSave").disabled = false; }
  };
  $("#bkClear")?.addEventListener("click", async () => {
    if (!confirmDelete($("#bkClear"))) return;
    try { await keepScroll(onDelete); } catch (e) { $("#bkMsg").textContent = e.message; }
  });
}
/* 삭제는 한 번 더 눌러야 실행 (실수 방지). 브라우저 확인창 대신 버튼 글자를 바꿔서 확인 */
function confirmDelete(btn) {
  if (btn.dataset.armed) return true;
  btn.dataset.armed = "1"; btn.textContent = "한 번 더 누르면 삭제"; btn.classList.add("danger");
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = "삭제"; btn.classList.remove("danger"); } }, 3000);
  return false;
}

/* 대진표: 경기 줄 → 결과 입력/수정/삭제 */
function openEditor(row, data) {
  const game = data.groups.flatMap((g) => g.games).find((x) => String(x.id) === row.dataset.gid);
  openScoreEditor(row, {
    left: game.done ? game.scoreA : "", right: game.done ? game.scoreB : "", court: game.done ? game.court : null, done: game.done,
    onSave: async (a, b, court) => {
      await api(`/brackets/games/${game.id}/result`, { method: "PUT", body: { scoreA: a, scoreB: b, court } });
      toast(game.done ? "결과를 수정했습니다." : "결과를 저장했습니다. 경기기록에도 반영됩니다.");
      await loadBracket(true);
    },
    onDelete: async () => {
      await api(`/brackets/games/${game.id}/result`, { method: "DELETE" });
      toast("결과를 삭제했습니다. (경기기록에서도 삭제)");
      await loadBracket(true);
    },
  });
}

/* 저장된 경기 줄 → 수정/삭제. 선수명 수정은 관리자·개발자만
 *  - 점수입력: 출전 선수 또는 관리자·개발자 / 경기기록(adminOnly): 관리자·개발자만
 *  - onDone: 저장·삭제 후 다시 불러올 함수 */
function setupSavedRowEdit(box, matches, { adminOnly = false, onDone = refreshToday } = {}) {
  const myId = auth.me?.id;
  box.querySelectorAll(".score-row.saved[data-mid]").forEach((row) => {
    const m = matches.find((x) => String(x.id) === row.dataset.mid);
    if (!m) return;
    const inGame = [...m.myTeam, ...m.oppTeam].some((p) => p.id === myId);
    if (!(auth.isAdmin || (!adminOnly && inGame))) return; // 출전 선수(점수입력만) 또는 관리자
    row.classList.add("editable");
    row.setAttribute("role", "button"); row.tabIndex = 0;
    // 선수명 수정은 관리자·개발자만 (대진표 경기는 대진표와 어긋나지 않게 제외)
    // 수정 창은 점수입력 줄과 같은 모양. 이름 칸은 관리자·개발자만 고칠 수 있고, 그 외에는 보기만
    const names = { left: m.myTeam.map((p) => p.name), right: m.oppTeam.map((p) => p.name), readonly: !auth.isAdmin || m.inBracket };
    row.onclick = () => openScoreEditor(row, {
      left: m.myScore, right: m.oppScore, court: m.court, done: true, names,
      onSave: async (l, r, court, picked) => {
        // 화면의 왼쪽은 내 팀(=경기의 mySide 팀)이므로 A/B로 되돌림
        const [scoreA, scoreB] = m.mySide === "B" ? [r, l] : [l, r];
        const body = { scoreA, scoreB, court };
        if (picked) [body.teamA, body.teamB] = m.mySide === "B" ? [picked.right, picked.left] : [picked.left, picked.right];
        await api(`/matches/${m.id}`, { method: "PUT", body });
        toast("경기 결과를 수정했습니다.");
        await onDone();
      },
      onDelete: async () => {
        await api(`/matches/${m.id}`, { method: "DELETE" });
        toast("경기를 삭제했습니다.");
        await onDone();
      },
    });
  });
}

/* ---------- 화면 캡처 (관리자·개발자만) ----------
 * 상단바의 카메라 버튼 → 지금 페이지 전체(스크롤 아래까지)를 PNG 이미지로 만들어 팝업에 보여줌.
 * [저장]: 휴대폰은 공유 창(사진에 저장 등), PC는 파일로 내려받기. 저장하면 팝업이 자동으로 닫힘. 이미지를 길게 눌러 저장해도 됨.
 * 캡처 라이브러리(modern-screenshot, MIT)는 처음 누를 때만 불러옴: public/vendor/ */
let shotLib = null;
function loadShotLib() {
  if (window.modernScreenshot) return Promise.resolve(window.modernScreenshot);
  return shotLib ||= new Promise((resolve, reject) => {
    const sc = document.createElement("script");
    sc.src = "/vendor/modern-screenshot-4.6.6.js";
    sc.onload = () => resolve(window.modernScreenshot);
    sc.onerror = () => { shotLib = null; reject(new Error("캡처 기능을 불러오지 못했습니다.")); };
    document.head.appendChild(sc);
  });
}
async function capturePage() {
  const btn = $("#camBtn");
  if (btn.disabled) return;
  btn.disabled = true;
  openMenu(false);
  toast("화면을 캡처하는 중…");
  try {
    const lib = await loadShotLib();
    const body = document.body;
    const blob = await lib.domToBlob(body, {
      width: body.scrollWidth, height: Math.max(body.scrollHeight, document.documentElement.scrollHeight),
      scale: Math.min(window.devicePixelRatio || 1, 2),
      backgroundColor: getComputedStyle(body).backgroundColor,
      // 떠 있는 버튼·안내·메뉴는 빼고 페이지 내용만
      style: { margin: "0" }, // 캡처본 위·왼쪽에 빈 띠가 생기지 않게
      filter: (el) => !(el instanceof Element) || !el.matches?.(".toast, .menu, .menu-scrim, .modal, #rescue, .ptr, .cam-btn"),
      type: "image/png",
    });
    const d = new Date(), p2 = (n) => String(n).padStart(2, "0");
    const name = `eden-${currentRoute().name || "page"}-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}.png`;
    showShot(blob, name);
  } catch (err) {
    toast(err.message || "캡처하지 못했습니다.");
  } finally { btn.disabled = false; }
}
function showShot(blob, name) {
  const url = URL.createObjectURL(blob);
  const wrap = document.createElement("div");
  wrap.className = "modal";
  wrap.innerHTML = `<div class="modal-card shot-card" role="dialog" aria-modal="true" aria-label="화면 캡처">
      <div class="shot-img"><img alt="캡처한 화면"></div>
      <div class="btn-row">
        <button class="btn" type="button" id="shotSave">저장</button>
        <button class="btn ghost" type="button" id="shotClose">닫기</button>
      </div>
    </div>`;
  wrap.querySelector("img").src = url;
  document.body.appendChild(wrap);
  lockScroll();
  const close = () => { wrap.remove(); unlockScroll(); URL.revokeObjectURL(url); window.removeEventListener("hashchange", close); };
  wrap.addEventListener("click", (e) => { if (e.target === wrap) close(); });
  wrap.querySelector("#shotClose").onclick = close;
  window.addEventListener("hashchange", close);
  wrap.querySelector("#shotSave").onclick = async () => {
    const file = new File([blob], name, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) { // 휴대폰: 공유 창 → '이미지 저장'
      try { await navigator.share({ files: [file] }); close(); toast("저장되었습니다."); return; } // 저장(공유) 완료 → 팝업 닫기
      catch (e) { if (e?.name === "AbortError") return; } // 공유 창에서 취소하면 팝업은 그대로
    }
    const a = document.createElement("a"); // PC: 파일로 내려받기
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(close, 300); // 내려받기 시작 후 팝업 닫기 (주소 해제는 조금 뒤에)
    toast("저장되었습니다.");
  };
}
$("#camBtn").addEventListener("click", capturePage);
$("#homeBtn").addEventListener("click", () => { openMenu(false); go("#/score"); }); // 홈: 점수입력으로

/* ---------- 시작 ---------- */
if (!location.hash) location.hash = auth.token ? "#/score" : "#/login";
// 로그인 뒤 등급이 바뀌었을 수 있으니(관리자 지정 등) 시작할 때 내 정보를 새로 받음
if (auth.token) api("/me").then((r) => { if (r?.member) auth.setMe({ ...auth.me, ...r.member }); }).catch(() => {});
render();
// 화면을 정상적으로 그렸음을 index.html의 복구 장치에 알림 (자동 새로고침 표시도 초기화)
window.__edenReady = true;
try { sessionStorage.removeItem("eden.autoReload"); } catch {}
if (/[?&]r=\d+/.test(location.search)) history.replaceState(null, "", location.pathname + location.hash); // 주소의 ?r=… 정리
