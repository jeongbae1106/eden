-- 대진표
-- brackets: 대진표 1건 (단식/복식, 개인전/팀전, 그룹 수)
-- bracket_players: 그룹별 참가자. (bracket_id, member_id)가 기본키라 한 사람이 두 그룹에 들어갈 수 없음
-- bracket_games: 대진 경기. 결과를 입력하면 matches 표에 정식 경기로 저장되고 match_id로 연결됨
CREATE TABLE brackets (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  type        TEXT    NOT NULL CHECK (type IN ('singles', 'doubles')),
  mode        TEXT    NOT NULL CHECK (mode IN ('individual', 'team')),
  group_count INTEGER NOT NULL CHECK (group_count BETWEEN 1 AND 4),
  created_by  INTEGER REFERENCES members(id),
  created_at  TEXT    NOT NULL              -- YYYY-MM-DD hh:mm:ss (한국 시간)
);

CREATE TABLE bracket_players (
  bracket_id INTEGER NOT NULL REFERENCES brackets(id) ON DELETE CASCADE,
  group_no   INTEGER NOT NULL CHECK (group_no BETWEEN 0 AND 3),   -- 0=A, 1=B, 2=C, 3=D
  member_id  INTEGER NOT NULL REFERENCES members(id),
  team_no    INTEGER,                                             -- 팀전: 같은 번호끼리 한 팀
  PRIMARY KEY (bracket_id, member_id)
);

CREATE TABLE bracket_games (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  bracket_id INTEGER NOT NULL REFERENCES brackets(id) ON DELETE CASCADE,
  group_no   INTEGER NOT NULL CHECK (group_no BETWEEN 0 AND 3),
  seq        INTEGER NOT NULL,                                    -- 그룹 안 경기 순서 (1부터)
  a1 INTEGER NOT NULL REFERENCES members(id), a2 INTEGER REFERENCES members(id),
  b1 INTEGER NOT NULL REFERENCES members(id), b2 INTEGER REFERENCES members(id),
  match_id   INTEGER REFERENCES matches(id) ON DELETE SET NULL    -- 결과 입력 전에는 NULL
);
CREATE INDEX idx_bracket_games ON bracket_games(bracket_id, group_no, seq);
