-- 회원 등급: '정회원'(회원가입) / '게스트'(로그인 화면에서 게스트 체크)
-- 기존 회원은 모두 '정회원'으로 설정됩니다.
ALTER TABLE members ADD COLUMN grade TEXT NOT NULL DEFAULT '정회원' CHECK (grade IN ('정회원', '게스트'));
CREATE INDEX idx_members_grade ON members(grade);
