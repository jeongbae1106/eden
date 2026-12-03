-- 회원 등급에 '관리자', '개발자' 추가
--   게스트 < 정회원 < 관리자 < 개발자  (위 등급은 아래 등급의 권한을 모두 가짐)
-- SQLite는 기존 CHECK 조건을 바꿀 수 없어서, 새 칸을 만들어 값을 옮긴 뒤 이름을 바꿉니다.
-- (members 표를 다시 만들지 않으므로 경기 기록·로그인 상태는 그대로 유지됩니다.)
ALTER TABLE members ADD COLUMN grade_new TEXT NOT NULL DEFAULT '정회원'
  CHECK (grade_new IN ('정회원', '게스트', '관리자', '개발자'));
UPDATE members SET grade_new = grade;
DROP INDEX IF EXISTS idx_members_grade;
ALTER TABLE members DROP COLUMN grade;
ALTER TABLE members RENAME COLUMN grade_new TO grade;
CREATE INDEX idx_members_grade ON members(grade);

-- 개발자 지정
UPDATE members SET grade = '개발자' WHERE name = '윤정배';
