-- 회원 삭제 표시: 실제로 지우지 않고 deleted = 1 로 표시 (경기 기록은 그대로 보존)
-- 삭제된 회원은 회원목록·경기기록 선수표·랭킹·이름 입력에서 빠지고, 로그인할 수 없습니다.
-- 같은 이름으로 새로 가입할 수도 없습니다(이름이 겹치면 지난 경기 기록과 섞이므로).
ALTER TABLE members ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;
