-- 기금 납부 체크: 날짜별·회원별로 관리자/개발자가 체크 (경기기록 선수 표의 [기금] 칸)
-- 행이 있으면 체크됨, 없으면 체크 안 됨
CREATE TABLE fund_checks (
  day        TEXT    NOT NULL,                                      -- YYYY-MM-DD
  member_id  INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  checked_by INTEGER REFERENCES members(id),
  checked_at TEXT    NOT NULL,                                      -- YYYY-MM-DD hh:mm:ss (한국 시간)
  PRIMARY KEY (day, member_id)
);
