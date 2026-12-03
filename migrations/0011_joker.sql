-- 팀전용 가상 회원 '조커'
-- 팀 인원이 한 명 모자랄 때 대진표에 넣어 인원을 맞춤. 대진표에는 'JK'로 표시되고,
-- 실제 경기에서는 같은 팀 회원 중 가능한 사람이 대신 들어가서 경기함.
-- 로그인 불가(비밀번호 없음), 회원 목록·이름 입력·랭킹에는 나오지 않음.
ALTER TABLE members ADD COLUMN is_joker INTEGER NOT NULL DEFAULT 0;
INSERT INTO members (name, phone, pw_hash, pw_salt, joined_at, grade, is_joker)
  VALUES ('조커', '', '!', '!', datetime('now', '+9 hours'), '게스트', 1);
