-- 두 번째 조커 (인당 3·5게임 대진표의 조커 자리용)
-- 팀전에서 직접 넣은 조커와 표의 조커 자리(J)가 한 경기에 함께 나올 수 있어서, 한 경기에 조커가 두 명까지 들어갈 수 있게 함.
-- 대진표에는 둘 다 JK로 표시됨. 로그인 불가, 회원 목록·랭킹에 나오지 않음.
INSERT INTO members (name, phone, pw_hash, pw_salt, joined_at, grade, is_joker)
  VALUES ('조커2', '', '!', '!', datetime('now', '+9 hours'), '게스트', 1);
