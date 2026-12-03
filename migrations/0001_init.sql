-- EDEN 초기 표 구조
-- 이름은 members 표에만 저장하고, 다른 표는 회원 id로 연결합니다.
-- 그래서 이름을 바꾸면 모든 경기 기록과 통계에 새 이름이 바로 반영됩니다.

CREATE TABLE members (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  phone      TEXT    NOT NULL,
  pw_hash    TEXT    NOT NULL,
  pw_salt    TEXT    NOT NULL,
  joined_at  TEXT    NOT NULL              -- YYYY-MM-DD hh:mm:ss (한국 시간)
);

CREATE TABLE sessions (
  token      TEXT    PRIMARY KEY,
  member_id  INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL,
  expires_at TEXT    NOT NULL
);
CREATE INDEX idx_sessions_member ON sessions(member_id);

CREATE TABLE matches (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  type        TEXT    NOT NULL CHECK (type IN ('singles', 'doubles')),
  score_a     INTEGER NOT NULL CHECK (score_a BETWEEN 0 AND 6),
  score_b     INTEGER NOT NULL CHECK (score_b BETWEEN 0 AND 6),
  winner      TEXT    NOT NULL CHECK (winner IN ('A', 'B', 'D')),  -- D = 무승부
  recorded_by INTEGER REFERENCES members(id),
  recorded_at TEXT    NOT NULL              -- YYYY-MM-DD hh:mm:ss (한국 시간)
);
CREATE INDEX idx_matches_recorded_at ON matches(recorded_at);

-- 경기 1건당 출전 선수 수만큼(단식 2줄, 복식 4줄) 저장됩니다.
-- 통계(승/패/무, 파트너별, 상대별)는 이 표에서 계산합니다.
CREATE TABLE match_players (
  match_id    INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  member_id   INTEGER NOT NULL REFERENCES members(id),
  team        TEXT    NOT NULL CHECK (team IN ('A', 'B')),
  result      TEXT    NOT NULL CHECK (result IN ('W', 'L', 'D')),  -- 승 / 패 / 무
  recorded_at TEXT    NOT NULL,             -- 기간 조회를 빠르게 하려고 matches에서 복사
  PRIMARY KEY (match_id, member_id)
);
CREATE INDEX idx_mp_member_time ON match_players(member_id, recorded_at);
