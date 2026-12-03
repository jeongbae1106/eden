-- 대진표 참가자: 대진표 번호(1~9, A, B …), 남/여, 시드 여부
ALTER TABLE bracket_players ADD COLUMN code TEXT;
ALTER TABLE bracket_players ADD COLUMN gender TEXT CHECK (gender IS NULL OR gender IN ('M', 'F'));
ALTER TABLE bracket_players ADD COLUMN seed INTEGER NOT NULL DEFAULT 0;
