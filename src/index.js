/**
 * EDEN 테니스 클럽 API (Cloudflare Workers + D1)
 *
 * /api/* 요청은 이 코드가 처리하고, 그 밖의 요청은 public/ 폴더의 화면 파일이 응답합니다.
 *
 * POST /api/signup          회원가입        { name, phone, password }
 * POST /api/login           로그인          { name, password, guest? }  -> { token, member }
 *                           guest=true: 게스트로 로그인 (처음이면 '게스트' 등급으로 자동 등록)
 * POST /api/logout          로그아웃
 * GET  /api/me              내 정보
 * PUT  /api/me              내 정보 변경    { name, phone, password? }
 * GET  /api/members         회원 목록 (이름, 가입일). 삭제된 회원은 빠짐
 * GET  /api/members/:id     회원 정보 (개발자·본인만)       PUT 같은 주소: 회원 정보 수정 { name, phone, password? }
 * DELETE /api/members/:id   회원 삭제 (관리자·개발자). 실제로 지우지 않고 deleted = 1
 * POST /api/members         계정생성 (관리자·개발자) { name, phone, password, grade: 정회원|게스트 }
 * POST /api/matches         점수 추가       { type, court, teamA:[이름], teamB:[이름], scoreA, scoreB }  court: 강일|해비치|서테클|광나루|기타
 * GET  /api/matches/today   오늘 내가 출전한 경기 목록
 * GET  /api/matches/last-day  마지막으로 경기가 기록된 날짜 { date } (경기가 없으면 null)
 * GET  /api/matches/day     특정 날짜(?date=YYYY-MM-DD)의 모든 경기 목록 (&member=id 이면 그 회원이 나온 경기만, 그 회원 기준)
 * GET  /api/stats/day-players     특정 날짜(?date=YYYY-MM-DD, 기본 오늘)에 경기한 모든 선수의 승/패/무 (가나다순)
 * GET  /api/stats/today-players   위와 같음 (오늘). 선수별 기금 체크(fund)도 포함
 * PUT  /api/fund            기금 체크       { date, memberId, paid }  (관리자·개발자만)
 * GET  /api/ranking         랭킹 ?year=YYYY&period=q1|q2|q3|q4|h1|h2|all (승 +2, 패 -1, 무 0)
 * GET  /api/stats           통계            ?member=id&period=today|1m|6m|12m|custom&from=YYYY-MM-DD&to=YYYY-MM-DD
 */

const SESSION_DAYS = 90;
const MEMBER = "정회원";
const GUEST = "게스트";
const ADMIN = "관리자";
const DEV = "개발자";
// 등급 높이: 위 등급은 아래 등급의 권한을 모두 가짐 (게스트 < 정회원 < 관리자 < 개발자)
const GRADE_LEVEL = { [GUEST]: 0, [MEMBER]: 1, [ADMIN]: 2, [DEV]: 3 };
const atLeast = (member, grade) => (GRADE_LEVEL[member?.grade] ?? 0) >= GRADE_LEVEL[grade];
const COURTS = ["강일", "해비치", "서테클", "광나루", "기타"]; // 코트 장소 (migrations/0013)
const PBKDF2_ITERATIONS = 100000; // Workers에서 허용하는 최대값

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }
    try {
      return await route(request, env, url);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: "서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요." }, 500);
    }
  },
};

async function route(request, env, url) {
  const p = url.pathname;
  const m = request.method;

  if (p === "/api/signup" && m === "POST") return signup(request, env);
  if (p === "/api/login" && m === "POST") return login(request, env);

  // 아래부터는 로그인 필요
  const me = await requireMember(request, env);

  if (p === "/api/logout" && m === "POST") return logout(request, env);
  if (p === "/api/me" && m === "GET") return json({ member: publicMe(me) });

  // 게스트는 점수입력 페이지의 조회(오늘 내 경기, 오늘 경기 기록)와 대진표 보기만 가능
  if (me.grade === GUEST) {
    if (p === "/api/matches/today" && m === "GET") return listMatches(env, me, todayKst(), true);
    // 게스트도 오늘 진행된 모든 경기는 볼 수 있음 (다른 날짜는 불가)
    if (p === "/api/matches/day" && m === "GET") return listMatches(env, me, todayKst(), false);
    if (p === "/api/stats/today-players" && m === "GET") return dayPlayers(env, new URL(url.origin), me);
    if (p === "/api/brackets/latest" && m === "GET") return latestBracket(env); // 대진표는 보기만 가능
    if (p === "/api/matches" && m === "POST") throw new HttpError(403, "게스트는 점수를 입력할 수 없습니다.");
    throw new HttpError(403, "게스트는 경기기록을 조회할 수 없습니다.");
  }

  if (p === "/api/me" && m === "PUT") return updateMember(request, env, me, me.id);
  if (p === "/api/members" && m === "GET") return listMembers(env);
  if (p === "/api/members" && m === "POST") return createMember(request, env, me);
  if (p === "/api/brackets/latest" && m === "GET") return latestBracket(env);
  if (p === "/api/brackets/group" && m === "POST") return createBracketGroup(request, env, me);
  const gameMatch = p.match(/^\/api\/brackets\/games\/(\d+)\/result$/);
  if (gameMatch && m === "PUT") return setGameResult(request, env, me, Number(gameMatch[1]));
  if (gameMatch && m === "DELETE") return clearGameResult(env, me, Number(gameMatch[1]));
  const gradeMatch = p.match(/^\/api\/members\/(\d+)\/grade$/);
  if (gradeMatch && m === "PUT") return setMemberGrade(request, env, me, Number(gradeMatch[1]));
  const memberPath = p.match(/^\/api\/members\/(\d+)$/);
  if (memberPath && m === "GET") return getMember(env, me, Number(memberPath[1]));
  if (memberPath && m === "PUT") return updateMember(request, env, me, Number(memberPath[1]));
  if (memberPath && m === "DELETE") return deleteMember(env, me, Number(memberPath[1]));
  if (p === "/api/matches" && m === "POST") return addMatch(request, env, me);
  const matchIdPath = p.match(/^\/api\/matches\/(\d+)$/);
  if (matchIdPath && m === "PUT") return editMatch(request, env, me, Number(matchIdPath[1]));
  if (matchIdPath && m === "DELETE") return deleteMatch(env, me, Number(matchIdPath[1]));
  if (p === "/api/matches/today" && m === "GET") return listMatches(env, me, todayKst(), true);
  if (p === "/api/matches/last-day" && m === "GET") {
    const r = await env.DB.prepare("SELECT MAX(substr(recorded_at, 1, 10)) AS d FROM matches WHERE recorded_at <= ?").bind(todayKst() + " 23:59:59").first();
    return json({ date: r?.d || null });
  }
  if (p === "/api/matches/day" && m === "GET") {
    const day = url.searchParams.get("date") || todayKst();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new HttpError(400, "날짜를 YYYY-MM-DD 형식으로 입력해 주세요.");
    const memberId = Number(url.searchParams.get("member"));
    if (url.searchParams.get("member")) {
      if (!Number.isInteger(memberId) || memberId <= 0) throw new HttpError(400, "회원 정보가 올바르지 않습니다.");
      return listMatches(env, { id: memberId }, day, true); // 그 회원이 왼쪽, 결과도 그 회원 기준
    }
    return listMatches(env, me, day, false);
  }
  if ((p === "/api/stats/day-players" || p === "/api/stats/today-players") && m === "GET") return dayPlayers(env, url, me);
  if (p === "/api/fund" && m === "PUT") return setFund(request, env, me);
  if (p === "/api/ranking" && m === "GET") return ranking(env, url);
  if (p === "/api/stats" && m === "GET") return stats(env, me, url);

  throw new HttpError(404, "요청한 기능을 찾을 수 없습니다.");
}

/* ------------------------------------------------------------------ */
/* 회원                                                                */
/* ------------------------------------------------------------------ */

async function signup(request, env) {
  const body = await readJson(request);
  const name = cleanName(body.name);
  const phone = cleanPhone(body.phone);
  const password = checkPassword(body.password);

  const existing = await findMemberByName(env, name);
  if (existing?.deleted) {
    throw new HttpError(409, `'${name}'은(는) 삭제된 회원의 이름이라 사용할 수 없습니다. 다른 이름을 사용하거나 관리자에게 문의해 주세요.`);
  }
  if (existing && existing.grade === GUEST) {
    // 게스트로 쓰던 이름: 게스트 때 비밀번호와 같으면 정회원으로 전환 (경기 기록 유지)
    if (!(await verifyPassword(password, existing.pw_salt, existing.pw_hash))) {
      throw new HttpError(409, `'${name}'은(는) 게스트로 등록된 이름입니다. 게스트로 쓰던 비밀번호를 입력하면 정회원으로 전환됩니다.`);
    }
    await env.DB.prepare("UPDATE members SET grade = ?, phone = ?, joined_at = ? WHERE id = ?")
      .bind(MEMBER, phone, nowKst(), existing.id).run();
    return json({ ok: true, upgraded: true }, 201);
  }
  if (existing) {
    throw new HttpError(409, `'${name}' 이름은 이미 등록되어 있습니다. 다른 이름을 사용해 주세요.`);
  }
  const { hash, salt } = await hashPassword(password);
  try {
    await env.DB.prepare(
      "INSERT INTO members (name, phone, pw_hash, pw_salt, joined_at, grade) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(name, phone, hash, salt, nowKst(), MEMBER).run();
  } catch (e) {
    if (String(e).includes("UNIQUE")) {
      throw new HttpError(409, `'${name}' 이름은 이미 등록되어 있습니다. 다른 이름을 사용해 주세요.`);
    }
    throw e;
  }
  return json({ ok: true }, 201);
}

/* 계정생성 (관리자·개발자): 정회원 또는 게스트 계정을 만듦. 게스트는 전화번호를 비워도 됨 */
async function createMember(request, env, me) {
  if (!atLeast(me, ADMIN)) throw new HttpError(403, "계정생성은 관리자만 할 수 있습니다.");
  const body = await readJson(request);
  const grade = body.grade === GUEST ? GUEST : body.grade === MEMBER ? MEMBER : null;
  if (!grade) throw new HttpError(400, "정회원 또는 게스트를 선택해 주세요.");
  const name = cleanName(body.name);
  const phone = grade === GUEST && !String(body.phone ?? "").trim() ? "" : cleanPhone(body.phone);
  const password = checkPassword(body.password);
  const existing = await findMemberByName(env, name);
  if (existing?.deleted) throw new HttpError(409, `'${name}'은(는) 삭제된 회원의 이름이라 사용할 수 없습니다.`);
  if (existing) throw new HttpError(409, `'${name}' 이름은 이미 등록되어 있습니다.`);
  const { hash, salt } = await hashPassword(password);
  try {
    await env.DB.prepare("INSERT INTO members (name, phone, pw_hash, pw_salt, joined_at, grade) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(name, phone, hash, salt, nowKst(), grade).run();
  } catch (e) {
    if (String(e).includes("UNIQUE")) throw new HttpError(409, `'${name}' 이름은 이미 등록되어 있습니다.`);
    throw e;
  }
  return json({ ok: true, grade }, 201);
}

async function login(request, env) {
  const body = await readJson(request);
  const name = String(body.name ?? "").trim();
  const password = String(body.password ?? "");
  if (!name) throw new HttpError(400, "이름을 입력해 주세요.");
  if (!password) throw new HttpError(400, "비밀번호를 입력해 주세요.");

  let member = await findMemberByName(env, name);
  if (member?.is_joker) throw new HttpError(401, "사용할 수 없는 이름입니다.");
  if (member?.deleted) throw new HttpError(401, "삭제된 회원입니다. 관리자에게 문의해 주세요.");
  if (body.guest === true) {
    // 게스트 로그인: 처음 쓰는 이름이면 '게스트' 등급으로 등록, 이미 게스트면 비밀번호 확인
    if (member && member.grade !== GUEST) {
      throw new HttpError(401, "정회원으로 등록된 이름입니다. [게스트] 체크를 해제하고 로그인해 주세요.");
    }
    if (!member) {
      const cleanGuestName = cleanName(name);
      checkPassword(password);
      const { hash, salt } = await hashPassword(password);
      await env.DB.prepare(
        "INSERT INTO members (name, phone, pw_hash, pw_salt, joined_at, grade) VALUES (?, '', ?, ?, ?, ?)"
      ).bind(cleanGuestName, hash, salt, nowKst(), GUEST).run();
      member = await findMemberByName(env, cleanGuestName);
    } else if (!(await verifyPassword(password, member.pw_salt, member.pw_hash))) {
      throw new HttpError(401, "비밀번호가 맞지 않습니다.");
    }
  } else {
    if (!member) throw new HttpError(401, "등록되지 않은 이름입니다. 이름을 확인하거나 회원가입을 해 주세요.");
    if (member.grade === GUEST) {
      throw new HttpError(401, "게스트로 등록된 이름입니다. [게스트]를 체크하고 로그인하거나, 회원가입으로 정회원이 되어 주세요.");
    }
    if (!(await verifyPassword(password, member.pw_salt, member.pw_hash))) {
      throw new HttpError(401, "비밀번호가 맞지 않습니다.");
    }
  }

  const token = randomToken();
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 86400000);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(fmtKst(now)),
    env.DB.prepare("INSERT INTO sessions (token, member_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
      .bind(token, member.id, fmtKst(now), fmtKst(expires)),
  ]);
  return json({ token, member: publicMe(member) });
}

async function logout(request, env) {
  const token = bearer(request);
  await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
  return json({ ok: true });
}

/* 회원 정보 보기·수정: 본인 또는 개발자만 */
async function loadEditableMember(env, me, id) {
  if (me.id !== id && me.grade !== DEV) throw new HttpError(403, "회원정보 수정은 개발자와 본인만 할 수 있습니다.");
  const target = await env.DB.prepare("SELECT * FROM members WHERE id = ? AND deleted = 0 AND is_joker = 0").bind(id).first();
  if (!target) throw new HttpError(404, "회원을 찾을 수 없습니다.");
  return target;
}
async function getMember(env, me, id) {
  return json({ member: publicMe(await loadEditableMember(env, me, id)) });
}

async function updateMember(request, env, me, id) {
  const target = await loadEditableMember(env, me, id);
  const body = await readJson(request);
  const name = cleanName(body.name);
  // 게스트는 전화번호 없이 등록되므로 비워 둘 수 있음
  const phone = target.grade === GUEST && !String(body.phone ?? "").trim() ? "" : cleanPhone(body.phone);
  const newPassword = body.password ? checkPassword(body.password) : null;

  if (name.toLowerCase() !== target.name.toLowerCase()) {
    const other = await findMemberByName(env, name);
    if (other && other.id !== target.id) {
      throw new HttpError(409, other.deleted
        ? `'${name}'은(는) 삭제된 회원의 이름이라 사용할 수 없습니다.`
        : `'${name}' 이름은 이미 다른 회원이 사용 중입니다.`);
    }
  }

  // 이름은 members 표에만 있으므로, 여기서 바꾸면 경기 기록·통계에 모두 새 이름이 표시됩니다.
  if (newPassword) {
    const { hash, salt } = await hashPassword(newPassword);
    await env.DB.prepare("UPDATE members SET name = ?, phone = ?, pw_hash = ?, pw_salt = ? WHERE id = ?")
      .bind(name, phone, hash, salt, target.id).run();
  } else {
    await env.DB.prepare("UPDATE members SET name = ?, phone = ? WHERE id = ?")
      .bind(name, phone, target.id).run();
  }
  const updated = await env.DB.prepare("SELECT * FROM members WHERE id = ?").bind(target.id).first();
  return json({ member: publicMe(updated), passwordChanged: !!newPassword });
}

/* 회원 삭제 (관리자·개발자): deleted = 1 로 표시하고 로그인 상태를 끊음. 경기 기록은 그대로 둠
 * 본인은 삭제할 수 없고, 관리자는 개발자를 삭제할 수 없음 */
async function deleteMember(env, me, id) {
  if (!atLeast(me, ADMIN)) throw new HttpError(403, "회원 삭제는 관리자만 할 수 있습니다.");
  if (id === me.id) throw new HttpError(400, "본인은 삭제할 수 없습니다.");
  const target = await env.DB.prepare("SELECT id, name, grade FROM members WHERE id = ? AND deleted = 0 AND is_joker = 0").bind(id).first();
  if (!target) throw new HttpError(404, "회원을 찾을 수 없습니다.");
  if (target.grade === DEV && me.grade !== DEV) throw new HttpError(403, "개발자는 삭제할 수 없습니다.");
  await env.DB.batch([
    env.DB.prepare("UPDATE members SET deleted = 1 WHERE id = ?").bind(id),
    env.DB.prepare("DELETE FROM sessions WHERE member_id = ?").bind(id),
  ]);
  return json({ ok: true });
}

/* 등급 변경: 관리자·개발자가 할 수 있음
 *  - 정회원 ↔ 관리자 (관리자 지정/해제)
 *  - 게스트 → 정회원 (이름에 '게스트'가 들어간 계정은 불가). 전화번호가 비어 있으면 010-0000-0000, 비번이 없으면 1234로 채움
 *  - 정회원 → 게스트 (로그인 상태는 끊김 → 다음부터 [게스트] 체크 후 로그인)
 *  - 개발자는 대상 아님 */
const GUEST_DEFAULT_PHONE = "010-0000-0000", GUEST_DEFAULT_PW = "1234";
async function setMemberGrade(request, env, me, id) {
  if (!atLeast(me, ADMIN)) throw new HttpError(403, "관리자 지정은 관리자만 할 수 있습니다.");
  const body = await readJson(request);
  const grade = String(body.grade ?? "");
  if (grade !== ADMIN && grade !== MEMBER && grade !== GUEST) throw new HttpError(400, "등급 값이 올바르지 않습니다.");
  const target = await env.DB.prepare("SELECT id, name, grade, phone, pw_hash FROM members WHERE id = ? AND deleted = 0 AND is_joker = 0").bind(id).first();
  if (!target) throw new HttpError(404, "회원을 찾을 수 없습니다.");
  if (target.grade === GUEST) { // 게스트 → 정회원
    if (grade !== MEMBER) throw new HttpError(400, "게스트는 정회원으로만 변경할 수 있습니다.");
    if (target.name.includes("게스트")) throw new HttpError(400, "게스트는 정회원으로 변경할 수 없습니다.");
    const stmts = [env.DB.prepare("UPDATE members SET grade = ? WHERE id = ?").bind(MEMBER, id)];
    if (!String(target.phone ?? "").trim()) stmts.push(env.DB.prepare("UPDATE members SET phone = ? WHERE id = ?").bind(GUEST_DEFAULT_PHONE, id));
    if (!target.pw_hash) {
      const { hash, salt } = await hashPassword(GUEST_DEFAULT_PW);
      stmts.push(env.DB.prepare("UPDATE members SET pw_hash = ?, pw_salt = ? WHERE id = ?").bind(hash, salt, id));
    }
    stmts.push(env.DB.prepare("DELETE FROM sessions WHERE member_id = ?").bind(id)); // 게스트로 로그인돼 있던 것은 끊고 정회원으로 다시 로그인
    await env.DB.batch(stmts);
    return json({ member: { id: target.id, name: target.name, grade: MEMBER } });
  }
  if (grade === GUEST) { // 정회원 → 게스트
    if (target.grade !== MEMBER) throw new HttpError(400, "정회원만 게스트로 변경할 수 있습니다.");
    await env.DB.batch([
      env.DB.prepare("UPDATE members SET grade = ? WHERE id = ?").bind(GUEST, id),
      env.DB.prepare("DELETE FROM sessions WHERE member_id = ?").bind(id),
    ]);
    return json({ member: { id: target.id, name: target.name, grade: GUEST } });
  }
  if (target.grade !== MEMBER && target.grade !== ADMIN) {
    throw new HttpError(400, `${target.grade} 등급은 관리자로 바꿀 수 없습니다.`);
  }
  await env.DB.prepare("UPDATE members SET grade = ? WHERE id = ?").bind(grade, id).run();
  return json({ member: { id: target.id, name: target.name, grade } });
}

async function listMembers(env) {
  const { results } = await env.DB.prepare(
    `SELECT id, name, grade, substr(joined_at, 1, 10) AS joined,
            substr(COALESCE(last_seen_at, ''), 1, 10) = ? AS seen_today
       FROM members WHERE is_joker = 0 AND deleted = 0 ORDER BY grade = '게스트', name COLLATE NOCASE`
  ).bind(todayKst()).all();
  // 조커(팀전용 가상 회원)는 목록에서 빼고 따로 알려 줌 → 대진표생성 팀전 목록의 맨 끝에만 나옴
  const joker = await env.DB.prepare("SELECT id, name FROM members WHERE is_joker = 1 ORDER BY id LIMIT 1").first();
  return json({ members: results, joker: joker || null });
}

/* ------------------------------------------------------------------ */
/* 경기                                                                */
/* ------------------------------------------------------------------ */

async function addMatch(request, env, me) {
  const body = await readJson(request);
  const type = body.type === "singles" ? "singles" : body.type === "doubles" ? "doubles" : null;
  if (!type) throw new HttpError(400, "단식 또는 복식을 선택해 주세요.");
  const size = type === "singles" ? 1 : 2;
  const court = String(body.court ?? "");
  if (!COURTS.includes(court)) throw new HttpError(400, "코트(강일/해비치/서테클/광나루/기타)를 선택해 주세요.");

  const teamA = (Array.isArray(body.teamA) ? body.teamA : []).map((n) => String(n ?? "").trim());
  const teamB = (Array.isArray(body.teamB) ? body.teamB : []).map((n) => String(n ?? "").trim());
  if (teamA.length !== size || teamB.length !== size) {
    throw new HttpError(400, type === "singles" ? "단식은 우리 쪽 1명, 상대 1명을 입력해 주세요." : "복식은 팀당 2명씩 입력해 주세요.");
  }
  const labels = type === "singles" ? ["내 이름", "상대 이름"] : ["내 이름", "파트너", "상대 이름 1", "상대 이름 2"];
  const allNames = [...teamA, ...teamB];
  allNames.forEach((n, i) => {
    if (!n) throw new HttpError(400, `${labels[i]}을(를) 입력해 주세요.`);
  });
  const lower = allNames.map((n) => n.toLowerCase());
  if (new Set(lower).size !== lower.length) {
    throw new HttpError(400, "같은 이름이 두 번 입력되었습니다.");
  }

  const scoreA = parseScore(body.scoreA, "우리 점수");
  const scoreB = parseScore(body.scoreB, "상대 점수");
  const scoreError = checkGameScore(scoreA, scoreB);
  if (scoreError) throw new HttpError(400, scoreError);

  // 이름 → 회원 id (회원정보에 등록된 이름인지 검사)
  const placeholders = allNames.map(() => "?").join(",");
  const { results } = await env.DB.prepare(
    `SELECT id, name FROM members WHERE is_joker = 0 AND deleted = 0 AND name IN (${placeholders})`
  ).bind(...allNames).all();
  const byName = new Map(results.map((r) => [r.name.toLowerCase(), r]));
  const missing = allNames.filter((n) => !byName.has(n.toLowerCase()));
  if (missing.length) {
    throw new HttpError(400, `회원으로 등록되지 않은 이름입니다: ${missing.join(", ")}`);
  }

  const idsA = teamA.map((n) => byName.get(n.toLowerCase()).id);
  const idsB = teamB.map((n) => byName.get(n.toLowerCase()).id);
  if (!atLeast(me, ADMIN) && ![...idsA, ...idsB].includes(me.id)) throw new HttpError(403, PLAYER_ONLY);

  // 잘못된 중복 입력 막기: 10분 안에 같은 편·같은 상대(좌우 바뀐 경우 포함)의 같은 종류 경기가 이미 있으면 저장하지 않음
  const since = fmtKst(new Date(Date.now() - 10 * 60 * 1000));
  const { results: recent } = await env.DB.prepare(
    `SELECT mp.match_id, mp.team, mp.member_id FROM matches m JOIN match_players mp ON mp.match_id = m.id
      WHERE m.type = ? AND m.recorded_at >= ?`
  ).bind(type, since).all();
  const key = (ids) => [...ids].sort((x, y) => x - y).join(",");
  const want = [key(idsA), key(idsB)].sort().join("|");
  const sides = new Map();
  for (const r of recent) {
    if (!sides.has(r.match_id)) sides.set(r.match_id, { A: [], B: [] });
    sides.get(r.match_id)[r.team].push(r.member_id);
  }
  for (const x of sides.values()) {
    if ([key(x.A), key(x.B)].sort().join("|") === want) throw new HttpError(409, "방금 전 동일한 경기 기록이 추가되었습니다.");
  }

  const { id, recordedAt } = await insertMatch(env, me, { type, court, scoreA, scoreB, teamA: idsA, teamB: idsB });
  return json({ ok: true, id, recordedAt }, 201);
}

/* 경기 점수·코트 수정 (점수입력·대진표 공용). 기록 시각(recorded_at)·입력자·기온은 처음 그대로 유지 */
async function updateMatchScore(env, matchId, { scoreA, scoreB, court }) {
  const winner = scoreA > scoreB ? "A" : scoreB > scoreA ? "B" : "D";
  await env.DB.batch([
    env.DB.prepare("UPDATE matches SET score_a = ?, score_b = ?, winner = ?, court = ? WHERE id = ?").bind(scoreA, scoreB, winner, court, matchId),
    env.DB.prepare(
      "UPDATE match_players SET result = CASE WHEN ?1 = 'D' THEN 'D' WHEN team = ?1 THEN 'W' ELSE 'L' END WHERE match_id = ?2"
    ).bind(winner, matchId),
  ]);
}

/* 점수입력 화면의 경기 수정/삭제 권한: 출전 선수, 입력한 사람, 관리자 이상 */
// 경기 기록·점수 입력과 수정·삭제: 그 경기에 출전한 회원 또는 관리자/개발자만
const PLAYER_ONLY = "경기에 출전한 회원 또는 관리자만 입력·수정할 수 있습니다.";
const playedIn = (g, me) => [g.a1, g.a2, g.b1, g.b2].includes(me.id);

async function loadEditableMatch(env, me, matchId) {
  const match = await env.DB.prepare("SELECT id, type, recorded_by, recorded_at FROM matches WHERE id = ?").bind(matchId).first();
  if (!match) throw new HttpError(404, "경기를 찾을 수 없습니다.");
  if (!atLeast(me, ADMIN)) {
    const played = await env.DB.prepare("SELECT 1 FROM match_players WHERE match_id = ? AND member_id = ?").bind(matchId, me.id).first();
    if (!played) throw new HttpError(403, PLAYER_ONLY);
  }
  return match;
}

async function editMatch(request, env, me, matchId) {
  const match = await loadEditableMatch(env, me, matchId);
  const body = await readJson(request);
  const court = String(body.court ?? "");
  if (!COURTS.includes(court)) throw new HttpError(400, "코트(강일/해비치/서테클/광나루/기타)를 선택해 주세요.");
  const scoreA = parseScore(body.scoreA, "점수");
  const scoreB = parseScore(body.scoreB, "점수");
  const scoreError = checkGameScore(scoreA, scoreB);
  if (scoreError) throw new HttpError(400, scoreError);
  // 선수명 수정 (관리자·개발자만): teamA/teamB에 이름 배열이 오면 출전 선수를 바꿈
  if (body.teamA !== undefined || body.teamB !== undefined) {
    if (!atLeast(me, ADMIN)) throw new HttpError(403, "선수명 수정은 관리자만 할 수 있습니다.");
    const inBracket = await env.DB.prepare("SELECT 1 FROM bracket_games WHERE match_id = ?").bind(matchId).first();
    if (inBracket) throw new HttpError(400, "대진표 경기는 선수명을 수정할 수 없습니다. 삭제 후 다시 입력해 주세요.");
    const size = match.type === "doubles" ? 2 : 1;
    const teamA = cleanTeam(body.teamA), teamB = cleanTeam(body.teamB);
    if (teamA.length !== size || teamB.length !== size) {
      throw new HttpError(400, match.type === "doubles" ? "복식은 팀마다 2명의 이름을 입력해 주세요." : "단식은 팀마다 1명의 이름을 입력해 주세요.");
    }
    const allNames = [...teamA, ...teamB];
    const lower = allNames.map((n) => n.toLowerCase());
    if (new Set(lower).size !== lower.length) throw new HttpError(400, "같은 이름이 두 번 입력되었습니다.");
    const { results } = await env.DB.prepare(
      `SELECT id, name FROM members WHERE is_joker = 0 AND deleted = 0 AND name IN (${allNames.map(() => "?").join(",")})`
    ).bind(...allNames).all();
    const byName = new Map(results.map((r) => [r.name.toLowerCase(), r.id]));
    const missing = allNames.filter((n) => !byName.has(n.toLowerCase()));
    if (missing.length) throw new HttpError(400, `회원으로 등록되지 않은 이름입니다: ${missing.join(", ")}`);
    const winner = scoreA > scoreB ? "A" : scoreB > scoreA ? "B" : "D";
    const players = [...teamA.map((n) => ({ id: byName.get(n.toLowerCase()), team: "A" })), ...teamB.map((n) => ({ id: byName.get(n.toLowerCase()), team: "B" }))];
    // 점수와 출전 선수를 한 번에 바꿈 (batch = 하나라도 실패하면 전부 취소). 기록 시각은 처음 그대로
    await env.DB.batch([
      env.DB.prepare("UPDATE matches SET score_a = ?, score_b = ?, winner = ?, court = ? WHERE id = ?").bind(scoreA, scoreB, winner, court, matchId),
      env.DB.prepare("DELETE FROM match_players WHERE match_id = ?").bind(matchId),
      ...players.map((pl) =>
        env.DB.prepare("INSERT INTO match_players (match_id, member_id, team, result, recorded_at) VALUES (?, ?, ?, ?, ?)")
          .bind(matchId, pl.id, pl.team, winner === "D" ? "D" : pl.team === winner ? "W" : "L", match.recorded_at)),
    ]);
    await recalcElo(env); // 선수·결과가 바뀌면 이후 모든 경기의 ELO가 달라지므로 전체 다시 계산
    return json({ ok: true });
  }
  await updateMatchScore(env, matchId, { scoreA, scoreB, court });
  await recalcElo(env);
  return json({ ok: true });
}
const cleanTeam = (v) => (Array.isArray(v) ? v.map((n) => String(n ?? "").trim()).filter(Boolean) : []);

async function deleteMatch(env, me, matchId) {
  await loadEditableMatch(env, me, matchId);
  // 출전 기록(match_players)은 함께 지워지고, 대진표 경기였다면 '미진행'으로 돌아감
  await env.DB.batch([
    env.DB.prepare("UPDATE bracket_games SET match_id = NULL WHERE match_id = ?").bind(matchId),
    env.DB.prepare("DELETE FROM matches WHERE id = ?").bind(matchId),
  ]);
  await recalcElo(env);
  return json({ ok: true });
}

/* 경기 1건 저장 (점수입력·대진표 결과 입력 공용). teamA/teamB는 회원 id 배열 */
async function insertMatch(env, me, { type, court, scoreA, scoreB, teamA, teamB }) {
  const winner = scoreA > scoreB ? "A" : scoreB > scoreA ? "B" : "D"; // D = 무승부
  const recordedAt = nowKst();
  const temperature = await currentTemperature(env); // 실패하면 null (경기 저장은 계속)
  const row = await env.DB.prepare(
    "INSERT INTO matches (type, court, score_a, score_b, winner, recorded_by, recorded_at, temperature) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id"
  ).bind(type, court, scoreA, scoreB, winner, me.id, recordedAt, temperature).first();

  const players = [
    ...teamA.map((id) => ({ id, team: "A" })),
    ...teamB.map((id) => ({ id, team: "B" })),
  ];
  try {
    await env.DB.batch(players.map((pl) =>
      env.DB.prepare("INSERT INTO match_players (match_id, member_id, team, result, recorded_at) VALUES (?, ?, ?, ?, ?)")
        .bind(row.id, pl.id, pl.team, winner === "D" ? "D" : pl.team === winner ? "W" : "L", recordedAt)
    ));
  } catch (e) {
    await env.DB.prepare("DELETE FROM matches WHERE id = ?").bind(row.id).run();
    throw e;
  }
  await applyNewMatchElo(env, row.id, teamA, teamB, winner); // 이 경기의 기대승률 기록 + 선수 ELO 갱신
  return { id: row.id, recordedAt };
}

/* ------------------------------------------------------------------ */
/* 대진표                                                              */
/* ------------------------------------------------------------------ */
const GROUP_NAMES = ["A", "B", "C", "D"];

// 무작위 섞기 (Fisher-Yates). 암호용 난수를 써서 매번 고르게 다른 결과가 나오도록 함
const randInt = (n) => { const u = new Uint32Array(1); crypto.getRandomValues(u); return u[0] % n; };
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* 대진 생성 규칙 (복식 · 개인전). 인당 4게임 표는 아래, 3·5게임 표는 PLAIN_RULES_35 / MIXED_RULES_35 / TEAM_RULES_35
 *  인원×게임 수가 4로 나누어떨어지지 않으면 표에 조커 자리(J)가 있음: 조커 회원이 들어가고, 실제로는 같은 그룹(팀) 회원 중 가능한 사람이 대신 경기
 *  대진표는 번호(1~9, A=10, B=11)로 적혀 있고, 생성할 때 참가자에게 번호를 무작위로 줌.
 *  · 남녀 구분 없음: 그룹 인원별 표. 시드 회원은 정해진 번호 중에서 무작위, 나머지는 남은 번호에서 무작위
 *  · 남녀 구분: (숫자 쪽 인원, 문자 쪽 인원)별 표. 한쪽 성별은 1,2,3…, 다른 쪽은 A,B,C…
 *  표에 없는 조합은 "아직 지원되지 않는 매칭 조합입니다." */
const PLAIN_RULES = {
  5: { seeds: [], games: "12:34, 13:25, 14:35, 15:24, 23:45" },
  6: { seeds: ["1", "3"], games: "12:34, 15:46, 23:56, 14:25, 24:36, 16:35" },
  7: { seeds: ["1", "5"], games: "12:34, 56:17, 35:24, 14:67, 23:57, 16:25, 46:37" },
  8: { seeds: ["1", "7"], games: "12:34, 56:78, 13:57, 24:68, 37:48, 15:26, 16:38, 25:47" },
  9: { seeds: ["1", "4", "8"], games: "12:34, 56:78, 19:57, 23:68, 49:38, 15:26, 17:89, 36:45, 24:79" },
  10: { seeds: ["1", "8", "A"], games: "12:34, 56:78, 23:6A, 19:58, 3A:45, 27:89, 4A:68, 13:79, 46:59, 17:2A" },
  11: { seeds: ["1", "5", "8", "9"], games: "12:34, 56:78, 1B:9A, 23:68, 4A:57, 26:9B, 13:5B, 49:8A, 17:28, 5A:6B, 39:47" },
};
// 키: "숫자쪽인원-문자쪽인원"
const MIXED_RULES = {
  "3-3": "1A:2B, 3C:1B, 2C:3A, 3B:2A, 1C:2B, 1A:3C",
  "2-4": "1A:2B, 1C:2D, AB:CD, 1B:2C, 1D:2A, AC:BD",
  "3-4": "1A:2B, 3C:1D, 2A:3D, AB:CD, 1B:2C, 3A:1C, 2D:3B",
  "4-4": "12:34, AB:CD, 13:24, AC:BD, 1A:2B, 3C:4D, 1C:2D, 3A:4B",
  "3-5": "1A:2B, 3C:1D, 2E:3A, BC:DE, 1B:2C, 3D:1E, 2A:3B, AD:CE",
  "5-4": "12:34, AB:CD, 51:23, AC:BD, 4A:5B, 1C:2D, 3A:4C, 5B:1D, 24:35",
  "5-5": "12:34, AB:CD, 51:23, EA:BC, 4D:5E, 1A:2B, 3C:4D, 5A:1E, 2D:4B, 3E:5C",
};
const UNSUPPORTED = "아직 지원되지 않는 매칭 조합입니다.";
// 팀전(레드 R1~Rn / 블루 B1~Bn, 번호 = 팀 안 실력순): 팀 당 인원수별 대진표 (적힌 순서대로 경기 순서)
// 팀전 매칭 규칙 (팀 당 인원수 → 대진 순서). 10~15번은 A~F로 표기
const TEAM_RULES = {
  6: "R1R4:B1B4, R1R6:B2B5, R1R5:B1B5, R1R2:B1B2, R2R6:B3B5, R2R5:B3B4, R2R3:B2B3, R3R6:B4B5, R3R5:B2B6, R3R4:B1B6, R4R6:B4B6, R4R5:B3B6",
  7: "R1R6:B1B6, R1R7:B3B5, R1R2:B1B2, R1R5:B2B4, R2R7:B2B7, R2R5:B3B4, R3R5:B1B7, R3R7:B4B6, R2R4:B1B5, R3R6:B4B5, R3R4:B2B5, R4R6:B3B7, R6R7:B6B7, R4R5:B3B6",
  8: "R1R6:B1B6, R2R7:B1B8, R1R8:B2B7, R1R5:B2B4, R1R7:B3B5, R2R8:B4B6, R2R3:B2B3, R3R6:B4B5, R2R4:B1B5, R3R8:B3B8, R3R5:B1B7, R4R8:B5B7, R4R5:B3B6, R5R7:B4B8, R6R7:B6B7, R4R6:B2B8",
  9: "R2R8:B4B6, R1R7:B1B7, R1R5:B2B4, R1R6:B3B4, R1R8:B2B7, R2R3:B2B3, R3R9:B5B7, R2R9:B2B9, R3R4:B1B6, R2R4:B1B5, R3R6:B1B8, R4R9:B4B9, R4R7:B3B8, R5R8:B5B8, R6R9:B7B8, R7R8:B6B9, R5R7:B3B9, R5R6:B5B6",
  10: "R2R5:B3B4, R1RA:B4B7, R2R9:B5B6, R1R8:B3B6, R1R9:B1B9, R1R6:B2B5, R2R7:B1B8, R3R8:B2B9, R3R4:B1B6, R4R5:B2B7, R3RA:B5B8, R2RA:B2BA, R4R8:B4B8, R4R9:B3BA, R6R9:B7B8, R7R8:B5BA, R6R7:B4B9, R5R6:B1BA, R3R7:B3B7, R5RA:B6B9",
  11: "R1RB:B5B7, R2R5:B3B4, R4RB:B6B9, R1R8:B3B6, R2R7:B2B7, R1R4:B1B4, R3RA:B6B7, R1R9:B2B8, R2R8:B1B9, R3R4:B2B5, R5R7:B1BB, R3R6:B1B8, R3RB:B4BA, R2R9:B5B6, R6R7:B3BA, R6R9:B4BB, R7RA:B8B9, R8R9:B7BA, R5RA:B5BA, R4RA:B3BB, R5R6:B2B9, R8RB:B8BB",
  12: "R1RC:B2BB, R2R6:B3B5, R1R7:B1B7, R2RB:B1BC, R1RA:B5B6, R1RB:B3B9, R3R9:B4B8, R2RA:B2BA, R3R8:B1BA, R4RB:B7B8, R3RC:B6B9, R4R9:B3BA, R3R6:B2B7, R2R8:B4B6, R4R6:B1B9, R6RB:B6BB, R7RA:B8B9, R5R9:B2BC, R5RA:B4BB, R5R8:B5B8, R4RC:B4BC, R7R9:B5BB, R5RC:B7BA, R7R8:B3BC",
  13: "R2RD:B7B8, R1R7:B2B6, R3RD:B4BC, R2RA:B1BB, R3RA:B5B8, R1R9:B1B9, R1RB:B4B8, R2R9:B5B6, R1RD:B3BB, R3RB:B1BD, R6R8:B5B9, R4RC:B3BD, R4RB:B6B9, R6RB:B7BA, R2RC:B2BC, R3R7:B3B7, R5RC:B8B9, R4R8:B2BA, R5RA:B3BC, R9RC:BABB, R5R8:B6B7, R6R9:B2BD, R7R8:B4BB, R4R5:B4B5, RARD:BABD, R6R7:B1BC",
  14: "R1R7:B2B6, R2RB:B3BA, R2RD:B7B8, R1RD:B4BA, R1RE:B3BC, R2R9:B2B9, R2R7:B4B5, R3RE:B7BA, R1R5:B1B5, R9RC:B8BD, R4RE:B5BD, R3RC:B4BB, R4R9:B1BC, R6RE:B6BE, R3RA:B5B8, R3RB:B1BD, R5R6:B3B8, R8R9:B6BB, R4RD:B3BE, R6RA:B7B9, R7R8:B1BE, R5RA:B2BD, R7RB:B7BB, R5R8:B4B9, R4RC:B6BA, RARD:BBBC, RBRC:B9BE, R6R8:B2BC",
  15: "R2RD:B6B9, R1RB:B1BB, R3RF:B6BC, R1RA:B3B8, R1R8:B2B7, R3RD:B1BF, R1RE:B5BA, R2RF:B4BD, R4RD:B5BC, R3RE:B3BE, R3RC:B7B8, R6R7:B3BA, R4RC:B2BE, R2R9:B1BA, R2RB:B5B8, R5RC:B6BB, R4R8:B3B9, R4R9:B6B7, R5RA:B1BE, R9RF:B9BF, R5R9:B2BC, R8RA:B5BD, R5RE:B4BF, R7RD:B7BD, R6RE:B9BB, R6RA:B4BC, R7RF:B8BE, R6RB:B2BF, R7R8:B4BB, RBRC:BABD",
};
// 인당 3게임·5게임 표 (2026-10-20 생성·검증). J = 조커 자리
const PLAIN_RULES_35 = {
  3: {
    5: { seeds: [], games: "14:25, 12:34, 3J:45, 15:23" },
    6: { seeds: ["1", "3"], games: "14:26, 16:35, 24:3J, 2J:56, 15:34" },
    7: { seeds: ["1", "5"], games: "25:6J, 37:4J, 17:26, 34:56, 13:7J, 12:45" },
    8: { seeds: ["1", "7"], games: "58:67, 24:36, 15:48, 23:78, 13:56, 14:27" },
    9: { seeds: ["1", "4", "8"], games: "17:35, 58:69, 12:4J, 29:37, 47:68, 15:28, 39:46" },
    10: { seeds: ["1", "8", "A"], games: "17:28, 3J:56, 38:4A, 25:89, 16:47, 7J:9A, 29:34, 15:6A" },
    11: { seeds: ["1", "5", "8", "9"], games: "12:6J, 45:9B, 27:8A, 13:49, 68:AB, 23:5J, 69:78, 1A:35, 4B:7J" },
  },
  5: {
    5: { seeds: [], games: "15:24, 1J:35, 12:34, 2J:45, 13:25, 34:5J, 14:23" },
    6: { seeds: ["1", "3"], games: "34:56, 14:26, 1J:35, 25:36, 15:46, 24:3J, 16:23, 12:45" },
    7: { seeds: ["1", "5"], games: "24:57, 16:35, 13:47, 26:45, 1J:23, 17:46, 25:37, 14:56, 27:36" },
    8: { seeds: ["1", "7"], games: "34:57, 12:78, 16:35, 47:68, 13:24, 58:67, 23:46, 15:27, 18:36, 28:45" },
    9: { seeds: ["1", "4", "8"], games: "19:67, 23:4J, 29:58, 36:78, 17:24, 13:59, 47:68, 15:7J, 26:39, 45:89, 1J:38, 25:46" },
    10: { seeds: ["1", "8", "A"], games: "34:58, 29:6A, 17:59, 37:4A, 26:89, 1J:3A, 28:57, 14:6J, 35:69, 2A:45, 19:48, 13:27, 68:7A" },
    11: { seeds: ["1", "5", "8", "9"], games: "28:AB, 16:48, 39:5A, 25:47, 17:3B, 5B:6A, 24:38, 1A:67, 35:8B, 14:9A, 68:79, 12:5J, 49:7B, 23:69" },
  },
};
const MIXED_RULES_35 = {
  3: {
    "3-3": "3C:BJ, 1C:2A, 1A:3B, 1B:2J, 2C:3A",
    "2-4": "1D:2A, 2D:CJ, 1A:BJ, 1B:2C, AD:BC",
    "3-4": "3A:CJ, 1A:2B, 2D:3C, 1D:AJ, 2C:BJ, 1B:3D",
    "4-4": "1B:3A, 2A:4D, 1C:4B, 2D:3B, 1A:2C, 3D:4C",
    "3-5": "2B:CJ, 1J:3A, AB:DE, 1D:2C, 3C:EJ, 1A:BJ, 2D:3E",
    "5-4": "1A:2D, 3B:5D, 4A:5C, 12:3J, 3D:4C, 2A:4B, 1C:5B",
    "5-5": "2D:5B, 3E:CJ, 1A:4B, 4E:5D, 2A:3C, 1D:3J, 2E:4A, 1B:5C",
  },
  5: {
    "3-3": "1B:2A, 2C:3B, 1J:23, AC:BJ, 1A:3C, 2B:3A, 1C:2B, 1C:3A",
    "2-4": "1B:2C, AB:CD, 1A:2J, AC:BD, 1J:2D, AD:BC, 1C:2A, 1D:2B",
    "3-4": "AC:BD, 12:3J, AD:BC, 1B:2D, 1C:3A, 2B:3C, 1D:3B, 1A:2C, 2A:3D",
    "4-4": "AB:CD, 13:24, 1D:3B, 2A:4D, 1A:3C, 2C:4B, 1B:4A, 3D:4C, 2B:3A, 1C:2D",
    "3-5": "1C:2A, 2B:EJ, 1E:3D, AD:BC, 3E:AJ, 1D:2E, 2C:3B, 1A:BJ, CJ:DE, 2D:3A, 1B:3C",
    "5-4": "1A:4C, 2A:5D, 3C:5B, 1J:3D, 2D:4B, 2C:3A, 1B:5A, 4D:5C, 1D:3J, 1C:2B, 2J:45, 3B:4A",
    "5-5": "2D:3C, 2B:5A, 4E:5D, 1B:CJ, 2A:3E, 1A:4D, 1C:5E, 3B:4C, 1D:2J, 4A:5C, 3D:5B, 2E:4B, 1E:3A",
  },
};
const TEAM_RULES_35 = {
  3: {
    6: "R2R6:B3B5, R3R5:B2B6, R4R6:B4B6, R1R5:B1B5, R2R3:B1B4, R1R4:B2B3, R1R6:B1B6, R2R5:B3B4, R3R4:B2B5",
    7: "R3R5:B1B7, R1R7:B3B5, R4RJ:B2B6, R3R6:B4B5, R2R7:B2B7, R1R6:B1B6, R2R5:B3BJ, R3R7:B4B6, R4R6:B3B7, R1R5:B2B4, R2R4:B1B5",
    8: "R4R5:B2B7, R3R6:B1B8, R2R7:B4B5, R1R8:B3B6, R3R5:B3B5, R4R6:B4B6, R1R7:B1B7, R2R8:B2B8, R1R6:B2B5, R2R5:B1B6, R3R8:B4B7, R4R7:B3B8",
    9: "R2R9:B3B8, R3R8:B2B9, R1R7:B1B7, R6R8:B6B8, R3R4:B3B4, R2R5:B1B6, R1R6:B2B5, R5R7:B3B9, R1R9:B4B6, R4R8:B7BJ, R2R7:B4B5, R5RJ:B2B8, R4R6:B1B9, R3R9:B5B7",
    10: "R5R8:B5B8, R4RA:B4BA, R3R7:B3B7, R1R9:B1B9, R2R8:B4B6, R6R9:B7B8, R1RA:B5B6, R3R9:B2BA, R2R7:B1B8, R4R5:B3B6, R3R6:B4B5, R1R8:B2B7, R2RA:B3B9, R5R6:B1BA, R4R7:B2B9",
    11: "R2RB:B4B9, R4R9:B2BB, R5R6:B1BA, R1RA:B3B8, R3R8:B2B9, R7R9:B6BA, R1RB:B5B7, R4R5:B3BJ, R7R8:B4BB, R3RA:B6B7, R1R9:B1B9, R6R7:B5B8, R2R8:B3B7, R4RA:B4BA, R3RJ:B1B8, R6RB:B6BB, R2R5:B2B5",
    12: "R3R8:B3B8, R1RA:B1BA, R7RC:B7BC, R3R6:B4B5, R5R9:B6B8, R1RB:B3B9, R2RC:B4BA, R3RA:B2BB, R4R7:B5B6, R2RB:B1BC, R6RA:B7B9, R4R9:B3BA, R5R7:B1BB, R2R6:B2B6, R8R9:B5BC, R4RB:B7B8, R1R5:B2B4, R8RC:B9BB",
    13: "R2RD:B4BB, R9RB:B7BD, R4R7:B3B8, R3RA:B2BB, R6RJ:B1BC, R1RD:B5B9, R4R5:B2B7, R2RC:B1BD, R3R9:B3B9, R5R6:B5B6, RBRC:BBBC, R7RA:B7BA, R8RD:B8BD, R1R6:B3B4, R9RA:BCBJ, R3R8:B1BA, R1R7:B2B6, R2RB:B5B8, R5R8:B4B9, R4RC:B6BA",
    14: "R7RB:B7BB, R4RD:B4BD, R5RC:B5BC, R6RB:B8B9, R3R9:B1BB, R8RA:B5BD, R1RD:B2BC, R3RE:B3BE, R2RC:B6B8, R1RA:B1BA, R4R7:B2B9, R9RB:B6BE, R1R6:B3B4, R5RA:B7B8, R2RD:B5BA, R7R8:B1BE, R3R6:B2B7, R9RE:BABD, R4R5:B3B6, R8RC:B9BB, R2RE:B4BC",
    15: "R2RE:B4BC, R3R6:B2B7, R7RB:B5BD, R8RF:B9BE, R4RC:B8BJ, R7R9:B1BF, R5R8:B2BB, R4RB:B3BC, R2RJ:B1B9, R9RE:BABD, R1RF:B5BB, R4R6:B4B6, R5RA:B1BE, R3RF:B3BF, R1RD:B2BC, R8RC:B7BD, RARB:B6BF, R9RD:B8BE, R7RC:B9BA, R1RA:B4B7, R3RE:B6BB, R5R6:B3B8, R2RD:B5BA",
  },
  5: {
    6: "R3R5:B2B6, R2R6:B3B5, R1R5:B2B4, R2R4:B1B5, R4R6:B4B6, R1R3:B1B3, R5R6:B5B6, R1R4:B2B3, R2R3:B1B4, R4R5:B3B6, R3R6:B4B5, R1R2:B1B2, R2R5:B3B4, R3R4:B2B5, R1R6:B1B6",
    7: "R5R7:B5B7, R2R3:B1B4, R1R4:B2B3, R5R6:B4B7, R4R7:B5B6, R1R3:B1B3, R2R4:B2B4, R1R5:B1B5, R2R7:B3B6, R3R6:B2B7, R1R7:B4BJ, R2R6:B3B5, R3R5:B2B6, R4RJ:B1B7, R1R6:B2B5, R2R5:B1B6, R3R7:B3B7, R4R6:B4B6",
    8: "R2R3:B1B4, R1R4:B2B3, R5R8:B6B7, R2R4:B1B5, R3R6:B2B7, R2R7:B3B6, R1R8:B4B5, R4R5:B1B8, R2R6:B2B6, R4R7:B4B7, R3R5:B3B5, R4R8:B4B8, R1R7:B1B7, R5R6:B3B8, R3R8:B5B6, R1R5:B2B4, R6R7:B5B8, R2R8:B3B7, R1R6:B1B6, R3R7:B2B8",
    9: "R3R7:B5BJ, R2R8:B1B9, R6R9:B7B8, R3R5:B2B6, R4R9:B4B9, R2R6:B3B5, R1R7:B1B7, R4R6:B4B6, R3R8:B3B8, R2R9:B5B6, R5R6:B2B9, R4R8:B5B7, R2R3:B1B4, R1R9:B2B8, R5RJ:B3B7, R7R8:B6B9, R1R4:B2B3, R5R7:B4B8, R1R6:B1B6, R3R9:B3B9, R2R7:B2B7, R1R8:B4B5, R4R5:B1B8",
    10: "R1R8:B4B5, R3R6:B2B7, R5RA:B6B9, R2R9:B1BA, R7R8:B7B8, R1R6:B1B6, R2R4:B2B4, R3R7:B1B9, R6R9:B5BA, R2R7:B3B6, R4R5:B1B8, R1RA:B2B9, R3R8:B5B6, R5R6:B3B8, R2RA:B5B7, R5R7:B2BA, R3R9:B4B8, R4R8:B3B9, R1R5:B1B5, R4R9:B6B7, R3RA:B3BA, R6R7:B4B9, R2R8:B2B8, R1R9:B3B7, R4RA:B4BA",
    11: "R4R8:B5B7, R2RJ:B2B6, R5R6:B1BA, R3R8:B3B8, R1RA:B5B6, R5RB:B7B9, R2R7:B3BJ, R9RA:B8BB, R1RB:B2BA, R3R5:B3B5, R2R9:B4B7, R4R7:B2B9, R8RA:B8BA, R6RB:B6BB, R1R7:B1B7, R4R9:B3BA, R6R8:B5B9, R2RA:B1BB, R5R7:B4B8, R1R9:B1B9, R3R6:B2B7, R4RB:B4BB, R7R9:B6BA, R3RA:B4B9, R5R8:B2BB, R2RB:B5B8, R3R4:B1B6, R1R6:B3B4",
    12: "R4R9:B2BB, R3RA:B1BC, R5R6:B3B8, R1RC:B4B9, R7R8:B5BA, R4RB:B3BC, R3R5:B2B6, R8RA:B7BB, R2RB:B5B8, R3R9:B3B9, R4RA:B4BA, R1R8:B1B8, R2R7:B2B7, R5RC:B5BC, R6RB:B6BB, R2R9:B1BA, R7RA:B8B9, R3R6:B4B5, R4RC:B6BA, R5RB:B7B9, R6R8:B2BC, R2RC:B3BB, R1RA:B5B6, R4R6:B1B9, R7R9:B4BC, R1RB:B2BA, R3RC:B7B8, R2R8:B4B6, R5R7:B1BB, R1R9:B3B7",
    13: "R6R8:B3BB, R1RA:B5B6, R4RD:B8B9, R3R6:B2B7, R5R9:B1BD, R2RD:B3BC, R4R7:B4B7, R6R9:B5BA, R2RA:B1BB, R8RB:B7BC, R1RD:B4BA, R2R9:B2B9, RARB:B8BD, R5RD:B7BB, R2RJ:B4B5, R1R8:B1B8, R5RB:B6BA, R4RC:B3BD, R6R7:B1BC, R3RB:B5B9, R1RC:B2BB, R6RD:B6BD, R3R9:B4B8, R7RC:B9BA, R4RA:B2BC, R1R9:B3B7, R5R8:B4B9, R7RB:BBBJ, R3R4:B1B6, R5RC:B5BC, R7R8:B2BD, R3RA:B3BA, R2RC:B6B8",
    14: "R6RE:B9BB, R4RD:B5BC, R2RC:B1BD, R1R9:B4B6, R3R8:B2B9, R4R6:B3B7, R1R5:B1B5, RARD:B9BE, R6RB:B4BD, R7R9:B5BB, R3RE:B3BE, R1RB:B2BA, R5R7:B4B8, R3RA:B1BC, R2R6:B2B6, R9RE:BABD, R8RB:B5BE, R4RA:B6B8, R2RE:B4BC, R5R8:B3BA, R6R9:B1BE, R7RB:B6BC, R1RE:B7B8, R4R8:B1BB, R7RC:B9BA, R5RA:B2BD, R1RD:B3BB, R8RC:B8BC, R2RA:B5B7, R3RD:B6BA, R4RC:B2BE, R5RB:B7B9, R2R9:B3B8, R3RC:B4BB, R7RD:B7BD",
    15: "R2RB:B1BC, R5RD:B4BE, R8RC:B9BB, R4R7:B1BA, R5R6:B3B8, R3RA:B6B7, R4RB:B2BD, R2RF:B8B9, R3R9:B1BB, R8RA:B5BD, R4RE:B3BF, R6RC:B6BC, R1RB:B5B7, R5RE:B9BA, R6R7:B2BB, R2R8:B4B6, R1RD:B1BD, R4RF:B7BC, R9RA:B4BF, R8RE:B8BE, R2RD:B5BA, R7R9:B7B9, R1RE:B4BB, R2R3:B2B3, R7RD:B8BC, R5RF:B5BF, R9RB:B6BE, R1RC:B3BA, R6RE:B7BD, R5R9:B2BC, R4RD:B6BB, R3RF:BABJ, R7RA:B3BE, RBRC:B8BF, R3R6:B4B5, R1RA:B2B9, RCRF:BDBE, R8RJ:B1BF",
  },
};
// 인당 게임 수 → 표
const PLAIN_BY_K = { 4: PLAIN_RULES, ...PLAIN_RULES_35 };
const MIXED_BY_K = { 4: MIXED_RULES, ...MIXED_RULES_35 };
const TEAM_BY_K = { 4: TEAM_RULES, ...TEAM_RULES_35 };
const PER_PLAYER_OK = [3, 4, 5];
const TEAM_DIGITS = "123456789ABCDEF";
/* 팀전 규칙 문자열 → 경기 목록([R코드, R코드, B코드, B코드], 코드 = "1"~"F" 또는 조커 "J").
   형식·인원 범위·한 경기 중복·인당 게임 수(k게임, 조커 제외)를 검사 */
function parseTeamRule(n, k, table) {
  const games = table.split(",").map((t) => t.trim()).filter(Boolean).map((t) => {
    const m = /^R([1-9A-FJ])R([1-9A-FJ]):B([1-9A-FJ])B([1-9A-FJ])$/.exec(t);
    if (!m) throw new Error(`팀전 ${n}명·${k}게임 규칙 형식 오류: ${t}`);
    return m.slice(1);
  });
  const cnt = {};
  for (const [r1, r2, b1, b2] of games) {
    if (r1 === r2 || b1 === b2) throw new Error(`팀전 ${n}명·${k}게임 규칙: 한 경기에 같은 선수`);
    for (const c of [`R${r1}`, `R${r2}`, `B${b1}`, `B${b2}`]) {
      if (c[1] !== "J" && TEAM_DIGITS.indexOf(c[1]) + 1 > n) throw new Error(`팀전 ${n}명·${k}게임 규칙: ${c}는 인원 범위 밖`);
      cnt[c] = (cnt[c] || 0) + 1;
    }
  }
  for (const t of ["R", "B"]) for (let i = 0; i < n; i++) {
    const c = t + TEAM_DIGITS[i];
    if (cnt[c] !== k) throw new Error(`팀전 ${n}명·${k}게임 규칙: ${c}의 게임 수가 ${cnt[c] || 0}게임`);
  }
  return games;
}
/* 개인전 규칙(남녀 구분 없음/있음) 검사: 모든 번호가 k게임, 한 경기 중복 없음, 조커(J)는 한 경기에 한 명 */
function checkGroupRule(label, codes, k, table) {
  const cnt = {};
  for (const g of parseGames(table)) {
    const all = g.flat();
    if (all.length !== 4 || new Set(all).size !== 4) throw new Error(`${label}: 한 경기에 같은 선수 (${g.map((x) => x.join("")).join(":")})`);
    for (const c of all) {
      if (c !== "J" && !codes.includes(c)) throw new Error(`${label}: ${c}는 인원 범위 밖`);
      cnt[c] = (cnt[c] || 0) + 1;
    }
  }
  for (const c of codes) if (cnt[c] !== k) throw new Error(`${label}: ${c}의 게임 수가 ${cnt[c] || 0}게임`);
}
const parseGames = (str) => str.split(",").map((g) => g.trim().split(":").map((side) => [...side]));
// 시작 시 모든 규칙 검사 (잘못된 규칙이면 배포 직후 바로 드러나도록)
const TEAM_GAMES = Object.fromEntries(Object.entries(TEAM_BY_K).map(([k, rules]) =>
  [k, Object.fromEntries(Object.entries(rules).map(([n, t]) => [n, parseTeamRule(Number(n), Number(k), t)]))]));
const PLAIN_CODES = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "A", "B"];
for (const [k, rules] of Object.entries(PLAIN_BY_K)) for (const [n, r] of Object.entries(rules)) {
  checkGroupRule(`개인전 ${n}명·${k}게임`, PLAIN_CODES.slice(0, Number(n)), Number(k), r.games);
}
for (const [k, rules] of Object.entries(MIXED_BY_K)) for (const [key, t] of Object.entries(rules)) {
  const [x, y] = key.split("-").map(Number);
  checkGroupRule(`혼합 ${key}·${k}게임`, [...PLAIN_CODES.slice(0, x), ..."ABCDE".slice(0, y)], Number(k), t);
}

/* 조커 자리 채우기: 경기마다 그 경기에 아직 없는 조커 회원을 넣음 (조커 회원은 여러 명일 수 있음) */
function fillJokers(slots, jokerIds) {
  return slots.map((game) => {
    const ids = [...game];
    ids.forEach((id, i) => {
      if (id !== "J") return;
      const j = jokerIds.find((x) => !ids.includes(x));
      if (j == null) throw new HttpError(500, "조커 회원이 부족합니다. DB 마이그레이션(조커)을 확인해 주세요.");
      ids[i] = j;
    });
    return ids;
  });
}
const loadJokerIds = async (env) => (await env.DB.prepare("SELECT id FROM members WHERE is_joker = 1 ORDER BY id").all()).results.map((r) => r.id);

/* players: [{id, gender, seed}] → { games: [{a:[id,id], b:[id,id]}], codes: Map(id → 번호) }
   표의 J(조커 자리)는 조커 회원으로 채움 → 실제로는 같은 그룹 회원 중 가능한 사람이 대신 경기 */
function buildGroupDraw(players, genderSplit, k, jokerIds) {
  const codes = new Map();
  let table;
  if (!genderSplit) {
    const rule = PLAIN_BY_K[k]?.[players.length];
    if (!rule) throw new HttpError(400, UNSUPPORTED);
    const seeds = players.filter((p) => p.seed), others = players.filter((p) => !p.seed);
    if (seeds.length !== rule.seeds.length) {
      throw new HttpError(400, rule.seeds.length
        ? `${players.length}명 그룹은 시드 ${rule.seeds.length}명을 지정해 주세요. (지금 ${seeds.length}명)`
        : `${players.length}명 그룹은 시드를 지정하지 않습니다. 시드 표시를 해제해 주세요.`);
    }
    const all = PLAIN_CODES.slice(0, players.length);
    const rest = all.filter((c) => !rule.seeds.includes(c));
    shuffle(rule.seeds).forEach((c, i) => codes.set(seeds[i].id, c));
    shuffle(rest).forEach((c, i) => codes.set(others[i].id, c));
    table = rule.games;
  } else {
    if (players.some((p) => p.gender !== "M" && p.gender !== "F")) throw new HttpError(400, "남여 구분: 모든 참가자의 M/F를 지정해 주세요.");
    const M = players.filter((p) => p.gender === "M"), F = players.filter((p) => p.gender === "F");
    const rules = MIXED_BY_K[k] || {};
    let digits, letters;
    if (rules[`${M.length}-${F.length}`]) { digits = M; letters = F; }
    else if (rules[`${F.length}-${M.length}`]) { digits = F; letters = M; }
    else throw new HttpError(400, UNSUPPORTED);
    shuffle(PLAIN_CODES.slice(0, digits.length)).forEach((c, i) => codes.set(digits[i].id, c));
    shuffle("ABCDE".slice(0, letters.length).split("")).forEach((c, i) => codes.set(letters[i].id, c));
    table = rules[`${digits.length}-${letters.length}`];
  }
  const byCode = new Map([...codes].map(([id, c]) => [c, id]));
  const slots = fillJokers(parseGames(table).map(([a, b]) => [...a, ...b].map((c) => (c === "J" ? "J" : byCode.get(c)))), jokerIds);
  const games = slots.map((ids) => ({ a: ids.slice(0, 2), b: ids.slice(2, 4) }));
  return { games, codes };
}

/* 팀전 대진표: players = [{id, team:"R"|"B", rank:1..n}] → 새 대진표(그룹 1개) */
async function createTeamBracket(env, me, body) {
  const players = (Array.isArray(body.players) ? body.players : []).map((p) => ({
    id: Number(p?.id), team: p?.team === "R" || p?.team === "B" ? p.team : null, rank: Number(p?.rank),
  }));
  if (players.some((p) => !Number.isInteger(p.id) || p.id <= 0 || !p.team || !Number.isInteger(p.rank))) {
    throw new HttpError(400, "팀전: 참가자의 팀과 순번 정보가 올바르지 않습니다.");
  }
  if (new Set(players.map((p) => p.id)).size !== players.length) throw new HttpError(400, "한 사람이 두 번 이상 선택되었습니다.");
  const R = players.filter((p) => p.team === "R"), B = players.filter((p) => p.team === "B");
  if (R.length !== B.length) throw new HttpError(400, "레드팀과 블루팀 인원이 같아야 합니다.");
  const k = Number(body.perPlayer);
  const n = R.length, table = TEAM_GAMES[k]?.[n];
  if (!table) throw new HttpError(400, UNSUPPORTED);
  for (const team of [R, B]) {
    const ranks = team.map((p) => p.rank).sort((a, b) => a - b);
    if (ranks.some((r, i) => r !== i + 1)) throw new HttpError(400, "팀 안 순번은 1번부터 빠짐없이 지정해 주세요.");
  }
  const { results } = await env.DB.prepare(`SELECT id, is_joker FROM members WHERE id IN (${players.map(() => "?").join(",")})`).bind(...players.map((p) => p.id)).all();
  if (results.length !== players.length) throw new HttpError(400, "회원이 아닌 참가자가 있습니다.");
  const jokerIds = new Set(results.filter((r) => r.is_joker).map((r) => r.id)); // 조커는 한 명만 (id 중복 검사로 보장)

  // 표의 코드(R1…RF, B1…BF) → 회원 id. RJ/BJ(조커 자리)는 조커 회원으로 채움
  const byCode = new Map(players.map((p) => [p.team + TEAM_DIGITS[p.rank - 1], p.id]));
  const slots = fillJokers(table.map(([r1, r2, b1, b2]) =>
    [["R", r1], ["R", r2], ["B", b1], ["B", b2]].map(([t, c]) => (c === "J" ? "J" : byCode.get(t + c)))), await loadJokerIds(env));
  const games = slots.map((ids) => ({ a: ids.slice(0, 2), b: ids.slice(2, 4) }));
  const br = await env.DB.prepare("INSERT INTO brackets (type, mode, group_count, per_player, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id")
    .bind("doubles", "team", 1, k, me.id, nowKst()).first();
  await env.DB.batch([
    // team_no: 1 = 레드, 2 = 블루 / code: R1, B3, RA …
    ...players.map((p) => env.DB.prepare("INSERT INTO bracket_players (bracket_id, group_no, member_id, team_no, code, gender, seed) VALUES (?, 0, ?, ?, ?, NULL, 0)")
      .bind(br.id, p.id, p.team === "R" ? 1 : 2, jokerIds.has(p.id) ? "JK" : p.team + TEAM_DIGITS[p.rank - 1])), // 10~15번은 A~F (RA, BD …), 조커는 JK
    ...games.map((x, k) => env.DB.prepare("INSERT INTO bracket_games (bracket_id, group_no, seq, a1, a2, b1, b2) VALUES (?, 0, ?, ?, ?, ?, ?)")
      .bind(br.id, k + 1, x.a[0], x.a[1], x.b[0], x.b[1])),
  ]);
  return json({ ok: true, bracketId: br.id, games: games.length }, 201);
}

/* 그룹 하나씩 대진표 생성. bracketId가 없으면 새 대진표를 만들고, 있으면 그 대진표의 해당 그룹을 새로 만듦 */
async function createBracketGroup(request, env, me) {
  if (!atLeast(me, ADMIN)) throw new HttpError(403, "대진표 생성은 관리자만 할 수 있습니다.");
  const body = await readJson(request);
  const k = Number(body.perPlayer);
  if (body.type !== "doubles" || !PER_PLAYER_OK.includes(k)) throw new HttpError(400, UNSUPPORTED);
  if (body.mode === "team") return createTeamBracket(env, me, body);
  if (body.mode !== "individual") throw new HttpError(400, UNSUPPORTED);
  const groupCount = Number(body.groupCount);
  if (!Number.isInteger(groupCount) || groupCount < 1 || groupCount > 3) throw new HttpError(400, "그룹 개수는 1~3개입니다.");
  const groupNo = Number(body.groupNo);
  if (!Number.isInteger(groupNo) || groupNo < 0 || groupNo >= groupCount) throw new HttpError(400, "그룹 정보가 올바르지 않습니다.");
  const genderSplit = !!body.genderSplit;
  const players = (Array.isArray(body.players) ? body.players : []).map((p) => ({
    id: Number(p?.id), gender: p?.gender === "M" || p?.gender === "F" ? p.gender : null, seed: !!p?.seed,
  }));
  if (players.some((p) => !Number.isInteger(p.id) || p.id <= 0)) throw new HttpError(400, "참가자 정보가 올바르지 않습니다.");
  if (new Set(players.map((p) => p.id)).size !== players.length) throw new HttpError(400, "한 사람이 두 번 이상 선택되었습니다.");
  if (players.length) {
    const { results } = await env.DB.prepare(`SELECT id FROM members WHERE is_joker = 0 AND deleted = 0 AND id IN (${players.map(() => "?").join(",")})`).bind(...players.map((p) => p.id)).all();
    if (results.length !== players.length) throw new HttpError(400, "회원이 아닌 참가자가 있습니다.");
  }
  const { games, codes } = buildGroupDraw(players, genderSplit, k, await loadJokerIds(env));

  let bracketId = Number(body.bracketId) || null;
  if (bracketId) {
    const br = await env.DB.prepare("SELECT id, group_count, per_player FROM brackets WHERE id = ?").bind(bracketId).first();
    if (!br || br.group_count !== groupCount || br.per_player !== k) bracketId = null; // 설정이 바뀌었으면 새 대진표
  }
  if (bracketId) {
    const done = await env.DB.prepare("SELECT 1 FROM bracket_games WHERE bracket_id = ? AND group_no = ? AND match_id IS NOT NULL LIMIT 1").bind(bracketId, groupNo).first();
    if (done) throw new HttpError(400, `${GROUP_NAMES[groupNo]} 그룹은 이미 결과가 입력된 경기가 있어 다시 생성할 수 없습니다.`);
    const ph = players.map(() => "?").join(",");
    const clash = await env.DB.prepare(
      `SELECT mem.name, bp.group_no FROM bracket_players bp JOIN members mem ON mem.id = bp.member_id
        WHERE bp.bracket_id = ? AND bp.group_no <> ? AND bp.member_id IN (${ph})`
    ).bind(bracketId, groupNo, ...players.map((p) => p.id)).first();
    if (clash) throw new HttpError(400, `${clash.name}님은 이미 ${GROUP_NAMES[clash.group_no]} 그룹에 있습니다.`);
  } else {
    const b = await env.DB.prepare("INSERT INTO brackets (type, mode, group_count, per_player, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id")
      .bind("doubles", "individual", groupCount, k, me.id, nowKst()).first();
    bracketId = b.id;
  }
  const stmts = [
    env.DB.prepare("DELETE FROM bracket_games WHERE bracket_id = ? AND group_no = ?").bind(bracketId, groupNo),
    env.DB.prepare("DELETE FROM bracket_players WHERE bracket_id = ? AND group_no = ?").bind(bracketId, groupNo),
    ...players.map((p) => env.DB.prepare("INSERT INTO bracket_players (bracket_id, group_no, member_id, code, gender, seed) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(bracketId, groupNo, p.id, codes.get(p.id), genderSplit ? p.gender : null, p.seed && !genderSplit ? 1 : 0)),
    ...games.map((x, k) => env.DB.prepare("INSERT INTO bracket_games (bracket_id, group_no, seq, a1, a2, b1, b2) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(bracketId, groupNo, k + 1, x.a[0], x.a[1], x.b[0], x.b[1])),
  ];
  await env.DB.batch(stmts);
  return json({ ok: true, bracketId, games: games.length }, 201);
}

// 정렬용: 숫자 → 문자, 팀전 코드(R1…, B1…)는 레드 먼저 번호순
// 예전에 R10처럼 저장된 팀전 코드도 RA 형태로 보여 줌
const teamCode = (c) => (c && /^[RB]1[0-5]$/.test(c) ? c[0] + TEAM_DIGITS[Number(c.slice(1)) - 1] : c);
const codeOrder = (c) => (c == null ? 999 : c === "JK" ? 900 : /^[RB][1-9A-F]$/.test(c) ? (c[0] === "R" ? 300 : 400) + TEAM_DIGITS.indexOf(c[1])
  : /^[RB]\d+$/.test(c) ? (c[0] === "R" ? 300 : 400) + Number(c.slice(1)) - 1
  : /^\d$/.test(c) ? Number(c) : 100 + c.charCodeAt(0));

/* 가장 최근 대진표 (그룹별 참가자·경기·결과) */
async function latestBracket(env) {
  const br = await env.DB.prepare(
    `SELECT b.*, mem.name AS created_by_name FROM brackets b LEFT JOIN members mem ON mem.id = b.created_by ORDER BY b.id DESC LIMIT 1`
  ).first();
  if (!br) return json({ bracket: null });
  const [players, games] = await Promise.all([
    env.DB.prepare(`SELECT bp.group_no, bp.member_id AS id, bp.team_no, bp.code, bp.gender, bp.seed, mem.is_joker, CASE WHEN mem.is_joker = 1 THEN 'JK' ELSE mem.name END AS name FROM bracket_players bp JOIN members mem ON mem.id = bp.member_id WHERE bp.bracket_id = ?`).bind(br.id).all(),
    env.DB.prepare(
      `SELECT g.id, g.group_no, g.seq, g.a1, g.a2, g.b1, g.b2, g.match_id,
              m.score_a, m.score_b, m.winner, m.court, m.recorded_at
         FROM bracket_games g LEFT JOIN matches m ON m.id = g.match_id
        WHERE g.bracket_id = ? ORDER BY g.group_no, g.seq`
    ).bind(br.id).all(),
  ]);
  // 조커: 팀전에서 직접 넣은 조커 + 표의 조커 자리(J)에 자동으로 들어간 조커 → 모두 JK로 표시
  const jokers = new Set(await loadJokerIds(env));
  const names = new Map([...[...jokers].map((id) => [id, "JK"]), ...players.results.map((p) => [p.id, p.name])]);
  const person = (id) => (id == null ? null : { id, name: names.get(id) ?? "(알 수 없음)", ...(jokers.has(id) ? { joker: true } : {}) });
  const groups = Array.from({ length: br.group_count }, (_, i) => ({
    no: i, name: GROUP_NAMES[i],
    players: players.results.filter((p) => p.group_no === i).map((p) => ({ id: p.id, name: p.name, team: p.team_no, code: teamCode(p.code), gender: p.gender, seed: !!p.seed, joker: !!p.is_joker }))
      // 번호 순 (숫자 → 문자), 번호가 없으면 이름순
      .sort((x, y) => codeOrder(x.code) - codeOrder(y.code) || x.name.localeCompare(y.name, "ko")),
    games: [],
  }));
  for (const g of games.results) {
    groups[g.group_no]?.games.push({
      id: g.id, seq: g.seq,
      teamA: [person(g.a1), person(g.a2)].filter(Boolean),
      teamB: [person(g.b1), person(g.b2)].filter(Boolean),
      done: g.match_id != null,
      scoreA: g.score_a, scoreB: g.score_b, winner: g.winner, court: g.court, recordedAt: g.recorded_at,
    });
  }
  return json({
    bracket: { id: br.id, type: br.type, mode: br.mode, groupCount: br.group_count, perPlayer: br.per_player, createdAt: br.created_at, createdBy: br.created_by_name },
    groups,
  });
}

/* 대진 경기 결과 입력/수정: matches 표에 정식 경기로 저장 (경기기록·랭킹에 반영) */
async function setGameResult(request, env, me, gameId) {
  const body = await readJson(request);
  const g = await env.DB.prepare(
    "SELECT g.*, b.type FROM bracket_games g JOIN brackets b ON b.id = g.bracket_id WHERE g.id = ?"
  ).bind(gameId).first();
  if (!g) throw new HttpError(404, "대진 경기를 찾을 수 없습니다.");
  if (!atLeast(me, ADMIN) && !playedIn(g, me)) throw new HttpError(403, PLAYER_ONLY);
  const court = String(body.court ?? "");
  if (!COURTS.includes(court)) throw new HttpError(400, "코트(강일/해비치/서테클/광나루/기타)를 선택해 주세요.");
  const scoreA = parseScore(body.scoreA, "왼쪽 점수");
  const scoreB = parseScore(body.scoreB, "오른쪽 점수");
  const scoreError = checkGameScore(scoreA, scoreB);
  if (scoreError) throw new HttpError(400, scoreError);
  // 이미 결과가 있으면 그 경기를 고침 (처음 기록 시각 유지). 없으면 새 경기로 저장
  if (g.match_id) {
    await updateMatchScore(env, g.match_id, { scoreA, scoreB, court });
    await recalcElo(env);
    return json({ ok: true, matchId: g.match_id });
  }
  const { id } = await insertMatch(env, me, {
    type: g.type, court, scoreA, scoreB,
    teamA: [g.a1, g.a2].filter((x) => x != null), teamB: [g.b1, g.b2].filter((x) => x != null),
  });
  await env.DB.prepare("UPDATE bracket_games SET match_id = ? WHERE id = ?").bind(id, gameId).run();
  return json({ ok: true, matchId: id });
}

async function clearGameResult(env, me, gameId) {
  const g = await env.DB.prepare("SELECT match_id, a1, a2, b1, b2 FROM bracket_games WHERE id = ?").bind(gameId).first();
  if (!g) throw new HttpError(404, "대진 경기를 찾을 수 없습니다.");
  if (!atLeast(me, ADMIN) && !playedIn(g, me)) throw new HttpError(403, PLAYER_ONLY);
  if (g.match_id) {
    await env.DB.prepare("UPDATE bracket_games SET match_id = NULL WHERE id = ?").bind(gameId).run();
    await env.DB.prepare("DELETE FROM matches WHERE id = ?").bind(g.match_id).run();
    await recalcElo(env);
  }
  return json({ ok: true });
}

/* ------------------------------------------------------------------ */
/* 랭킹                                                                */
/* 승점: 승 +2, 패 -1, 무 0. 랭킹은 승점 높은 순 1위부터 (같은 승점은 같은 순위). */
/* 해당 기간에 경기가 없는 회원은 순위 없이 아래쪽에 표시.                   */
/* ------------------------------------------------------------------ */

const PERIODS = {
  q1: ["01-01", "03-31"], q2: ["04-01", "06-30"], q3: ["07-01", "09-30"], q4: ["10-01", "12-31"],
  h1: ["01-01", "06-30"], h2: ["07-01", "12-31"], all: ["01-01", "12-31"],
};
// 비교 대상: 1분기→전년 4분기, 상반기→전년 하반기, 하반기→같은 해 상반기, 전체→전년 전체
function previousPeriod(year, period) {
  if (period === "all") return { year: year - 1, period: "all" };
  if (period === "h1") return { year: year - 1, period: "h2" };
  if (period === "h2") return { year, period: "h1" };
  const q = Number(period[1]);
  return q === 1 ? { year: year - 1, period: "q4" } : { year, period: "q" + (q - 1) };
}
const periodRangeOf = (year, period) => ({ from: `${year}-${PERIODS[period][0]}`, to: `${year}-${PERIODS[period][1]}` });

async function rankRows(env, from, to) {
  const { results } = await env.DB.prepare(
    `SELECT mem.id, mem.name,
            COALESCE(SUM(mp.result = 'W'), 0) AS w,
            COALESCE(SUM(mp.result = 'L'), 0) AS l,
            COALESCE(SUM(mp.result = 'D'), 0) AS d
       FROM members mem
       LEFT JOIN match_players mp ON mp.member_id = mem.id AND mp.recorded_at BETWEEN ? AND ?
      WHERE mem.grade <> '게스트'              -- 랭킹에 게스트는 포함하지 않음 (정회원·관리자·개발자)
        AND instr(mem.name, '게스트') = 0      -- 이름에 '게스트'가 들어간 회원도 게스트로 보고 제외
        AND mem.deleted = 0                   -- 삭제된 회원 제외
      GROUP BY mem.id`
  ).bind(from + " 00:00:00", to + " 23:59:59").all();
  const rows = results.map((r) => ({ ...r, games: r.w + r.l + r.d, points: r.w * 2 - r.l }));
  rows.sort((a, b) =>
    (b.games > 0) - (a.games > 0) || b.points - a.points || b.w - a.w || a.l - b.l || a.name.localeCompare(b.name, "ko"));
  // 순위: 승점 → (같으면) 승이 많은 순 → (같으면) 패가 적은 순.
  // 승점·승·패가 모두 같으면 같은 순위 (예: 1, 2, 2, 4)
  let prev = null;
  rows.forEach((r, i) => {
    if (!r.games) { r.rank = null; return; }
    r.rank = prev && prev.points === r.points && prev.w === r.w && prev.l === r.l ? prev.rank : i + 1;
    prev = r;
  });
  return rows;
}

async function ranking(env, url) {
  const thisYear = Number(todayKst().slice(0, 4));
  const year = Number(url.searchParams.get("year") || thisYear);
  const period = url.searchParams.get("period") || "all";
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new HttpError(400, "년도가 올바르지 않습니다.");
  if (!PERIODS[period]) throw new HttpError(400, "기간 값이 올바르지 않습니다.");

  const cur = periodRangeOf(year, period);
  // 순위 변동: 이 기간의 '마지막 경기 기록일'의 전일까지로 계산한 순위와 비교
  // (마지막 경기일에 경기한 선수 중 순위가 바뀐 선수에게만 ▲▼, 다음 경기일까지 그대로 유지)
  // 기간 안에 경기가 없거나, 마지막 경기일이 기간 첫날이면 비교하지 않음
  const last = await env.DB.prepare("SELECT MAX(substr(recorded_at, 1, 10)) AS d FROM matches WHERE recorded_at BETWEEN ? AND ?")
    .bind(cur.from + " 00:00:00", cur.to + " 23:59:59").first();
  const lastDay = last?.d || null;
  const prevTo = lastDay && lastDay > cur.from ? addDaysYmd(lastDay, -1) : null;
  const [rows, prevRows, first, lastPlayers] = await Promise.all([
    rankRows(env, cur.from, cur.to),
    prevTo ? rankRows(env, cur.from, prevTo) : Promise.resolve([]),
    env.DB.prepare("SELECT MIN(substr(recorded_at, 1, 4)) AS y FROM matches").first(),
    // 마지막 경기일에 경기한 회원 (이 회원들만 순위 변동 표시)
    prevTo ? env.DB.prepare("SELECT DISTINCT member_id FROM match_players WHERE recorded_at BETWEEN ? AND ?")
      .bind(lastDay + " 00:00:00", lastDay + " 23:59:59").all() : Promise.resolve({ results: [] }),
  ]);
  const prevRank = new Map(prevRows.map((r) => [r.id, r.rank]));
  const playedLast = new Set(lastPlayers.results.map((x) => x.member_id));
  for (const r of rows) {
    const p = playedLast.has(r.id) ? prevRank.get(r.id) ?? null : null; // 마지막 경기일에 안 나온 회원은 표시 안 함
    r.prevRank = prevRank.get(r.id) ?? null;
    // 양수: 순위 상승, 음수: 하락, 0: 같음, null: 비교 불가 (마지막 경기일 전일까지 경기 없음)
    r.change = r.rank && p ? p - r.rank : null;
  }
  const prevKey = { compare: "lastDay", lastDay, date: prevTo }; // date: 비교 기준일 (마지막 경기일의 전일)
  const firstYear = Math.min(Number(first?.y) || thisYear, thisYear);
  return json({ year, period, ...cur, previous: prevKey, firstYear, thisYear, rows });
}

/* 특정 날짜(한국 시간, 기본 오늘)에 입력된 모든 경기에 나온 선수별 승/패/무 */
/* 기금 체크/해제 (관리자·개발자만). 날짜·회원별 한 줄 */
async function setFund(request, env, me) {
  if (!atLeast(me, ADMIN)) throw new HttpError(403, "기금 체크는 관리자만 할 수 있습니다.");
  const body = await readJson(request);
  const day = String(body.date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new HttpError(400, "날짜를 YYYY-MM-DD 형식으로 입력해 주세요.");
  const memberId = Number(body.memberId);
  if (!Number.isInteger(memberId) || memberId <= 0) throw new HttpError(400, "회원 정보가 올바르지 않습니다.");
  if (body.paid) {
    await env.DB.prepare("INSERT INTO fund_checks (day, member_id, checked_by, checked_at) VALUES (?, ?, ?, ?) ON CONFLICT (day, member_id) DO NOTHING")
      .bind(day, memberId, me.id, nowKst()).run();
  } else {
    await env.DB.prepare("DELETE FROM fund_checks WHERE day = ? AND member_id = ?").bind(day, memberId).run();
  }
  return json({ ok: true, paid: !!body.paid });
}

const quarterStartOf = (ymd) => { const [y, m] = ymd.split("-").map(Number); return `${y}-${String(Math.floor((m - 1) / 3) * 3 + 1).padStart(2, "0")}-01`; };
const addDaysYmd = (ymd, n) => { const d = new Date(ymd + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

async function dayPlayers(env, url, me = null) {
  const day = url.searchParams.get("date") || todayKst();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new HttpError(400, "날짜를 YYYY-MM-DD 형식으로 입력해 주세요.");
  // 승점(승 +2, 패 -1, 무 0): 그날 승점 + 분기승점(그 날짜가 속한 분기 첫날 ~ 그 날짜까지 합)
  const qStart = quarterStartOf(day) + " 00:00:00";
  const dayStart = day + " 00:00:00", dayEnd = day + " 23:59:59";
  const { results } = await env.DB.prepare(
    `SELECT mp.member_id AS id, mem.name AS name, mem.grade AS grade,
            SUM(mp.recorded_at >= ?1 AND mp.result = 'W') AS w,
            SUM(mp.recorded_at >= ?1 AND mp.result = 'L') AS l,
            SUM(mp.recorded_at >= ?1 AND mp.result = 'D') AS d,
            SUM(CASE mp.result WHEN 'W' THEN 2 WHEN 'L' THEN -1 ELSE 0 END) AS qpoints
       FROM match_players mp
       JOIN members mem ON mem.id = mp.member_id
      WHERE mp.recorded_at BETWEEN ?3 AND ?2 AND mem.deleted = 0   -- 삭제된 회원은 선수 표에서 제외
      GROUP BY mp.member_id
     HAVING SUM(mp.recorded_at >= ?1) > 0  -- 그날 경기한 선수만`
  ).bind(dayStart, dayEnd, qStart).all();
  for (const r of results) r.points = r.w * 2 - r.l;
  // 랭킹: 그 날짜까지의 분기 랭킹([랭킹] 페이지와 같은 규칙, 게스트 제외)과, 전날 기준 랭킹을 비교해 변동 표시
  const yesterday = addDaysYmd(day, -1);
  const [curRanks, prevRanks] = await Promise.all([
    rankRows(env, qStart.slice(0, 10), day),
    rankRows(env, quarterStartOf(yesterday), yesterday),
  ]);
  const curRank = new Map(curRanks.map((r) => [r.id, r.rank])), prevRank = new Map(prevRanks.map((r) => [r.id, r.rank]));
  for (const r of results) {
    r.rank = curRank.get(r.id) ?? null;           // 게스트는 null
    const p = prevRank.get(r.id) ?? null;
    r.rankChange = r.rank && p ? p - r.rank : null; // 양수: 상승, 음수: 하락, 0: 같음, null: 비교 불가
  }
  // 기금 체크: 로그인한 모든 회원에게 내려줌 (체크·해제는 관리자·개발자만, setFund)
  if (me) {
    const { results: paid } = await env.DB.prepare("SELECT member_id FROM fund_checks WHERE day = ?").bind(day).all();
    const paidSet = new Set(paid.map((x) => x.member_id));
    for (const r of results) r.fund = paidSet.has(r.id);
  }
  // 가나다순 정렬 (한글·영문이 섞여도 한국어 순서로)
  results.sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const games = await env.DB.prepare("SELECT COUNT(*) AS n FROM matches WHERE recorded_at BETWEEN ? AND ?")
    .bind(day + " 00:00:00", day + " 23:59:59").first();
  return json({ date: day, matches: games?.n ?? 0, players: results });
}

/* ------------------------------------------------------------------ */
/* 기온: Open-Meteo(키 불필요, 비상업 무료)에서 코트 위치의 현재 기온을 가져옴 */
/* 위치는 wrangler.jsonc 의 vars.COURT_LAT / COURT_LON                     */
/* 같은 위치는 10분간 캐시해서 호출 수를 줄임. 3초 안에 응답 없으면 null     */
/* ------------------------------------------------------------------ */
async function currentTemperature(env) {
  const lat = Number(env.COURT_LAT), lon = Number(env.COURT_LON);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=temperature_2m&timezone=Asia%2FSeoul`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000), cf: { cacheTtl: 600, cacheEverything: true } });
    if (!res.ok) return null;
    const data = await res.json();
    const t = Number(data?.current?.temperature_2m);
    return Number.isFinite(t) ? Math.round(t * 10) / 10 : null;
  } catch (e) {
    console.warn("기온 조회 실패:", String(e));
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* ELO 포인트 (DB에 저장: members.elo, matches.exp_a/exp_b/elo_delta_a/elo_delta_b, migrations/0016)
 *  - 모든 선수 시작 점수 500, 기간과 관계없이 계속 누적
 *  - 팀 점수 = 팀원 점수 합 (단식은 본인 점수)
 *  - A팀 기대승률 EA = 1 / (1 + 10^((B팀 - A팀) / 400)),  B팀 EB = 1 / (1 + 10^((A팀 - B팀) / 400)) = 1 - EA
 *  - 결과 S: 승 1.0 / 무 0.5 / 패 0,  경기 후 각 선수 점수 += 50 × (S - E)
 *  - ELO 최소값은 0 (0 아래로 내려가지 않음)
 *  - 경기 당시 각 선수의 ELO(경기 직전 점수)는 match_players.elo_before에 기록 (migrations/0017)
 * 새 경기: 그 경기만 계산해 바로 저장 (항상 가장 최근 경기이므로)
 * 경기 수정·삭제: 순서가 바뀔 수 있어 모든 경기를 시간순으로 처음부터 다시 계산해 저장 (recalcElo)
 * D1 콘솔에서 날짜 등을 직접 고친 뒤에는 `UPDATE matches SET exp_a = NULL;` 을 실행하면 다음 화면에서 다시 계산됨 */
const ELO_START = 500, ELO_K = 50;
function eloGame(ra, rb, winner) {
  const expA = 1 / (1 + 10 ** ((rb - ra) / 400)), expB = 1 / (1 + 10 ** ((ra - rb) / 400));
  const sA = winner === "A" ? 1 : winner === "D" ? 0.5 : 0, sB = 1 - sA;
  return { expA, expB, deltaA: ELO_K * (sA - expA), deltaB: ELO_K * (sB - expB) };
}
async function recalcElo(env) {
  const { results } = await env.DB.prepare(
    `SELECT m.id, m.winner, mp.member_id, mp.team FROM matches m JOIN match_players mp ON mp.match_id = m.id ORDER BY m.recorded_at, m.id`
  ).all();
  const games = new Map();
  for (const r of results) {
    if (!games.has(r.id)) games.set(r.id, { winner: r.winner, A: [], B: [] });
    games.get(r.id)[r.team].push(r.member_id);
  }
  const ratings = new Map(), rate = (id) => ratings.get(id) ?? ELO_START, perMatch = [], perPlayer = [];
  for (const [id, g] of games) {
    [...g.A, ...g.B].forEach((p) => perPlayer.push([id, p, rate(p)])); // 경기 당시 ELO
    const e = eloGame(g.A.reduce((t, p) => t + rate(p), 0), g.B.reduce((t, p) => t + rate(p), 0), g.winner);
    g.A.forEach((p) => ratings.set(p, Math.max(0, rate(p) + e.deltaA))); // 최소 0
    g.B.forEach((p) => ratings.set(p, Math.max(0, rate(p) + e.deltaB)));
    perMatch.push([id, e.expA, e.expB, e.deltaA, e.deltaB]);
  }
  // 무료 요금제는 요청 1번에 DB 명령 50개까지라, 경기·선수 전체를 JSON 하나로 묶어 명령 2개로 저장
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE matches SET exp_a = json_extract(j.value, '$[1]'), exp_b = json_extract(j.value, '$[2]'),
              elo_delta_a = json_extract(j.value, '$[3]'), elo_delta_b = json_extract(j.value, '$[4]')
         FROM json_each(?1) AS j WHERE matches.id = json_extract(j.value, '$[0]')`
    ).bind(JSON.stringify(perMatch)),
    eloBeforeStmt(env, perPlayer),
    env.DB.prepare(
      `UPDATE members SET elo = COALESCE((SELECT json_extract(j.value, '$[1]') FROM json_each(?1) AS j
                                           WHERE json_extract(j.value, '$[0]') = members.id), ?2)`
    ).bind(JSON.stringify([...ratings]), ELO_START),
  ]);
}
// [경기 id, 선수 id, 경기 당시 ELO] 목록을 match_players.elo_before에 한 번에 기록
function eloBeforeStmt(env, rows) {
  return env.DB.prepare(
    `UPDATE match_players SET elo_before = json_extract(j.value, '$[2]') FROM json_each(?1) AS j
      WHERE match_players.match_id = json_extract(j.value, '$[0]') AND match_players.member_id = json_extract(j.value, '$[1]')`
  ).bind(JSON.stringify(rows));
}
// 아직 계산되지 않은 경기가 있는지 (배포 직후의 기존 경기, 콘솔에서 넣은 경기 등). exceptId 경기는 제외
async function eloMissing(env, exceptId = 0) {
  return !!(await env.DB.prepare(
    `SELECT 1 WHERE EXISTS (SELECT 1 FROM matches WHERE exp_a IS NULL AND id <> ?1)
                 OR EXISTS (SELECT 1 FROM match_players WHERE elo_before IS NULL AND match_id <> ?1)`
  ).bind(exceptId).first());
}
// 계산 안 된 경기가 있으면 전체 다시 계산
async function ensureElo(env) {
  if (await eloMissing(env)) await recalcElo(env);
}
// 새 경기 1건: 선수들의 지금 ELO로 계산해서 경기에 기대승률·변동량을 기록하고 선수 ELO에 더함
async function applyNewMatchElo(env, matchId, teamA, teamB, winner) {
  if (await eloMissing(env, matchId)) return recalcElo(env);
  const ids = [...teamA, ...teamB];
  const { results } = await env.DB.prepare(`SELECT id, elo FROM members WHERE id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all();
  const cur = new Map(results.map((r) => [r.id, r.elo ?? ELO_START])), rate = (id) => cur.get(id) ?? ELO_START;
  const e = eloGame(teamA.reduce((t, p) => t + rate(p), 0), teamB.reduce((t, p) => t + rate(p), 0), winner);
  const inList = (arr) => arr.map(() => "?").join(",");
  await env.DB.batch([
    env.DB.prepare("UPDATE matches SET exp_a = ?, exp_b = ?, elo_delta_a = ?, elo_delta_b = ? WHERE id = ?").bind(e.expA, e.expB, e.deltaA, e.deltaB, matchId),
    eloBeforeStmt(env, ids.map((p) => [matchId, p, rate(p)])), // 경기 당시 ELO (더하기 전 점수)
    env.DB.prepare(`UPDATE members SET elo = MAX(0, elo + ?) WHERE id IN (${inList(teamA)})`).bind(e.deltaA, ...teamA),
    env.DB.prepare(`UPDATE members SET elo = MAX(0, elo + ?) WHERE id IN (${inList(teamB)})`).bind(e.deltaB, ...teamB),
  ]);
}

/* 하루치 경기 목록. onlyMine=true면 내가 출전한 경기만.
 * 내가 출전한 경기는 내 팀이 왼쪽, 아니면 입력된 순서(A팀)가 왼쪽. 결과(승/패/무)는 왼쪽 팀 기준. */
async function listMatches(env, me, day, onlyMine) {
  await ensureElo(env);
  const filter = onlyMine
    ? "m.id IN (SELECT match_id FROM match_players WHERE member_id = ? AND recorded_at BETWEEN ? AND ?)"
    : "m.recorded_at BETWEEN ? AND ?";
  const binds = onlyMine ? [me.id, day + " 00:00:00", day + " 23:59:59"] : [day + " 00:00:00", day + " 23:59:59"];
  const { results } = await env.DB.prepare(
    `SELECT m.id, m.type, m.court, m.temperature, m.score_a, m.score_b, m.winner, m.recorded_at, m.recorded_by,
            EXISTS (SELECT 1 FROM bracket_games bg WHERE bg.match_id = m.id) AS in_bracket,
            m.exp_a, m.exp_b, m.elo_delta_a, m.elo_delta_b,
            mp.member_id, mp.team, mp.elo_before, mem.name
       FROM matches m
       JOIN match_players mp ON mp.match_id = m.id
       JOIN members mem ON mem.id = mp.member_id
      WHERE ${filter}
      ORDER BY m.recorded_at, m.id, mp.team, mp.rowid`
  ).bind(...binds).all();

  const map = new Map();
  for (const r of results) {
    if (!map.has(r.id)) {
      map.set(r.id, { id: r.id, type: r.type, court: r.court, temperature: r.temperature, scoreA: r.score_a, scoreB: r.score_b, winner: r.winner, recordedAt: r.recorded_at, recordedBy: r.recorded_by, inBracket: !!r.in_bracket,
        eloRow: r.exp_a == null ? null : { expA: r.exp_a, expB: r.exp_b, deltaA: r.elo_delta_a, deltaB: r.elo_delta_b }, A: [], B: [] });
    }
    map.get(r.id)[r.team].push({ id: r.member_id, name: r.name, eloBefore: r.elo_before }); // eloBefore: 경기 당시 ELO
  }
  // 화면에서는 항상 '나'의 팀이 왼쪽에 오도록 뒤집어서 보냅니다.
  const matches = [...map.values()].map((x) => {
    const mine = x.B.some((p) => p.id === me.id) ? "B" : "A";
    const other = mine === "A" ? "B" : "A";
    const e = x.eloRow;
    return {
      // 경기분석: 왼쪽(내 팀)·오른쪽 팀의 기대승률(0~1)과 ELO 변동량
      elo: e ? { my: { exp: e["exp" + mine], delta: e["delta" + mine] }, opp: { exp: e["exp" + other], delta: e["delta" + other] } } : null,
      id: x.id, type: x.type, court: x.court, temperature: x.temperature, recordedAt: x.recordedAt, recordedBy: x.recordedBy, inBracket: x.inBracket,
      mySide: mine, // 왼쪽(내 팀)이 경기의 A팀인지 B팀인지 — 수정할 때 점수를 A/B로 되돌리는 데 사용
      myTeam: orderMeFirst(x[mine], me.id), oppTeam: x[other],
      myScore: mine === "A" ? x.scoreA : x.scoreB,
      oppScore: mine === "A" ? x.scoreB : x.scoreA,
      result: x.winner === "D" ? "D" : x.winner === mine ? "W" : "L",
    };
  });
  return json({ date: day, matches });
}

/* ------------------------------------------------------------------ */
/* 통계                                                                */
/* ------------------------------------------------------------------ */

async function stats(env, me, url) {
  const memberId = url.searchParams.get("member") ? Number(url.searchParams.get("member")) : me.id;
  if (!Number.isInteger(memberId) || memberId <= 0) throw new HttpError(400, "회원 정보가 올바르지 않습니다.");
  await ensureElo(env);
  const member = await env.DB.prepare("SELECT id, name, elo FROM members WHERE id = ? AND deleted = 0").bind(memberId).first();
  if (!member) throw new HttpError(404, "회원을 찾을 수 없습니다.");

  const { from, to } = periodRange(url.searchParams);
  const start = from + " 00:00:00";
  const end = to + " 23:59:59";

  const pairQuery = (sameTeam) => env.DB.prepare(
    `SELECT o.member_id AS id, mem.name AS name,
            SUM(me.result = 'W') AS w, SUM(me.result = 'L') AS l, SUM(me.result = 'D') AS d
       FROM match_players me
       JOIN match_players o ON o.match_id = me.match_id AND o.member_id <> me.member_id
                            AND o.team ${sameTeam ? "=" : "<>"} me.team
       JOIN members mem ON mem.id = o.member_id
      WHERE me.member_id = ? AND me.recorded_at BETWEEN ? AND ? AND mem.deleted = 0
      GROUP BY o.member_id
      ORDER BY COUNT(*) DESC, w DESC, mem.name`
  ).bind(memberId, start, end);

  const [overall, partners, opponents, courts, temps] = await env.DB.batch([
    env.DB.prepare(
      `SELECT COALESCE(SUM(result = 'W'), 0) AS w, COALESCE(SUM(result = 'L'), 0) AS l, COALESCE(SUM(result = 'D'), 0) AS d
         FROM match_players WHERE member_id = ? AND recorded_at BETWEEN ? AND ?`
    ).bind(memberId, start, end),
    pairQuery(true),
    pairQuery(false),
    // 코트별 승/패/무
    env.DB.prepare(
      `SELECT m.court AS court, SUM(me.result = 'W') AS w, SUM(me.result = 'L') AS l, SUM(me.result = 'D') AS d
         FROM match_players me JOIN matches m ON m.id = me.match_id
        WHERE me.member_id = ? AND me.recorded_at BETWEEN ? AND ?
        GROUP BY m.court`
    ).bind(memberId, start, end),
    // 기온별(5°C 단위) 승/패/무. 구간 시작 = 5 단위 내림 (예: 12.3°C → 10, -2°C → -5). 기온 없는 경기는 bucket NULL
    env.DB.prepare(
      `SELECT CASE WHEN m.temperature IS NULL THEN NULL
                   ELSE CAST((m.temperature + 100) / 5 AS INTEGER) * 5 - 100 END AS bucket,
              SUM(me.result = 'W') AS w, SUM(me.result = 'L') AS l, SUM(me.result = 'D') AS d
         FROM match_players me JOIN matches m ON m.id = me.match_id
        WHERE me.member_id = ? AND me.recorded_at BETWEEN ? AND ?
        GROUP BY bucket
        ORDER BY bucket IS NULL, bucket`
    ).bind(memberId, start, end),
  ]);
  const byTemp = temps.results.map((r) => ({ from: r.bucket, to: r.bucket == null ? null : r.bucket + 5, w: r.w, l: r.l, d: r.d }));
  const byCourtMap = new Map(courts.results.map((r) => [r.court, r]));
  const byCourt = COURTS.map((c) => ({ court: c, w: byCourtMap.get(c)?.w ?? 0, l: byCourtMap.get(c)?.l ?? 0, d: byCourtMap.get(c)?.d ?? 0 }));

  return json({
    member: { id: member.id, name: member.name },
    from, to,
    overall: overall.results[0] ?? { w: 0, l: 0, d: 0 },
    partners: partners.results,
    opponents: opponents.results,
    byCourt,
    byTemp,
    elo: member.elo ?? ELO_START, // 누적 ELO 포인트 (members.elo)
  });
}

function periodRange(params) {
  const period = params.get("period") || "today";
  const today = todayKst();
  if (period === "today") return { from: today, to: today };
  // 최근 N개월 = N개월 전 같은 날의 다음 날 ~ 오늘 (예: 10/15 기준 1개월 = 9/16 ~ 10/15)
  if (period === "1m") return { from: shiftDate(today, { months: -1, days: 1 }), to: today };
  if (period === "6m") return { from: shiftDate(today, { months: -6, days: 1 }), to: today };
  if (period === "12m") return { from: shiftDate(today, { months: -12, days: 1 }), to: today };
  if (period === "custom") {
    const from = params.get("from"), to = params.get("to");
    const re = /^\d{4}-\d{2}-\d{2}$/;
    if (!re.test(from || "") || !re.test(to || "")) throw new HttpError(400, "기간을 YYYY-MM-DD 형식으로 입력해 주세요.");
    if (from > to) throw new HttpError(400, "시작일이 종료일보다 늦습니다.");
    return { from, to };
  }
  throw new HttpError(400, "기간 값이 올바르지 않습니다.");
}

/* ------------------------------------------------------------------ */
/* 인증·검사 도우미                                                    */
/* ------------------------------------------------------------------ */

async function requireMember(request, env) {
  const token = bearer(request);
  if (!token) throw new HttpError(401, "로그인이 필요합니다.");
  const row = await env.DB.prepare(
    `SELECT m.* FROM sessions s JOIN members m ON m.id = s.member_id
      WHERE s.token = ? AND s.expires_at > ? AND m.deleted = 0`
  ).bind(token, nowKst()).first();
  if (!row) throw new HttpError(401, "로그인이 만료되었습니다. 다시 로그인해 주세요.");
  // 오늘 처음 사용하면 접속 시각 기록 (하루 한 번만 씀)
  if (String(row.last_seen_at || "").slice(0, 10) !== todayKst()) {
    row.last_seen_at = nowKst();
    await env.DB.prepare("UPDATE members SET last_seen_at = ? WHERE id = ?").bind(row.last_seen_at, row.id).run();
  }
  return row;
}

function bearer(request) {
  const h = request.headers.get("Authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : "";
}

function findMemberByName(env, name) {
  return env.DB.prepare("SELECT * FROM members WHERE name = ? COLLATE NOCASE").bind(name).first();
}

function publicMe(m) {
  return { id: m.id, name: m.name, phone: m.phone, grade: m.grade, joined: String(m.joined_at).slice(0, 10) };
}

function cleanName(v) {
  const name = String(v ?? "").trim().replace(/\s+/g, " ");
  if (!name) throw new HttpError(400, "이름을 입력해 주세요.");
  if (name.length > 20) throw new HttpError(400, "이름은 20자 이내로 입력해 주세요.");
  if (/[,<>]/.test(name)) throw new HttpError(400, "이름에는 쉼표(,)나 < > 기호를 쓸 수 없습니다.");
  return name;
}

function cleanPhone(v) {
  const digits = String(v ?? "").replace(/\D/g, "");
  if (!/^01\d{8,9}$/.test(digits)) throw new HttpError(400, "전화번호를 010-1234-5678 형식으로 입력해 주세요.");
  return digits.length === 11
    ? `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`
    : `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
}

function checkPassword(v) {
  const pw = String(v ?? "");
  if (pw.length < 4) throw new HttpError(400, "비밀번호는 4자 이상 입력해 주세요.");
  if (pw.length > 64) throw new HttpError(400, "비밀번호는 64자 이내로 입력해 주세요.");
  return pw;
}

function parseScore(v, label) {
  const s = String(v ?? "").trim();
  if (!/^\d+$/.test(s)) throw new HttpError(400, `${label}를 입력해 주세요.`);
  const n = Number(s);
  if (n < 0 || n > 6) throw new HttpError(400, `${label}는 0부터 6 사이여야 합니다.`);
  return n;
}

/* 게임 점수 규칙
 * - 한쪽은 반드시 6점 (6:0 ~ 6:5)
 * - 동점은 5:5만 허용 (무승부)
 */
function checkGameScore(a, b) {
  if (a === b) return a === 5 ? null : "동점은 5:5만 입력할 수 있습니다.";
  if (a !== 6 && b !== 6) return "한쪽 점수는 반드시 6점이어야 합니다. (예: 6:4)";
  return null;
}

function orderMeFirst(team, myId) {
  return [...team].sort((a, b) => (a.id === myId ? -1 : b.id === myId ? 1 : 0));
}

/* 비밀번호는 원문을 저장하지 않고 PBKDF2(SHA-256) 해시로 저장합니다. */
async function hashPassword(password, saltHex) {
  const salt = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS }, key, 256);
  return { hash: bytesToHex(new Uint8Array(bits)), salt: bytesToHex(salt) };
}

async function verifyPassword(password, saltHex, expectedHex) {
  const { hash } = await hashPassword(password, saltHex);
  if (hash.length !== expectedHex.length) return false;
  let diff = 0;
  for (let i = 0; i < hash.length; i++) diff |= hash.charCodeAt(i) ^ expectedHex.charCodeAt(i);
  return diff === 0;
}

function randomToken() {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
}
const bytesToHex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const hexToBytes = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));

/* ------------------------------------------------------------------ */
/* 시간: 모든 시각은 한국 시간(KST, UTC+9) 'YYYY-MM-DD hh:mm:ss' 형식    */
/* ------------------------------------------------------------------ */

function fmtKst(date) {
  return new Date(date.getTime() + 9 * 3600000).toISOString().slice(0, 19).replace("T", " ");
}
const nowKst = () => fmtKst(new Date());
const todayKst = () => nowKst().slice(0, 10);

function shiftDate(ymd, { months, days = 0 }) {
  const [y, m, d] = ymd.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay) + days);
  return target.toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ */

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function readJson(request) {
  try { return await request.json(); }
  catch { throw new HttpError(400, "요청 형식이 올바르지 않습니다."); }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
