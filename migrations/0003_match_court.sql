-- 경기 코트 종류: '하드' / '잔디' / '클레이'
-- 이 파일 적용 전에 입력된 경기는 모두 '하드'로 설정됩니다.
ALTER TABLE matches ADD COLUMN court TEXT NOT NULL DEFAULT '하드' CHECK (court IN ('하드', '잔디', '클레이'));
