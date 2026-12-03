-- 코트 항목 변경: '하드/잔디/클레이'(코트 종류) → '강일/해비치/서테클/광나루/기타'(코트 장소)
-- SQLite는 기존 CHECK 조건을 바꿀 수 없어서, 기존 칸은 이름만 바꿔 보관하고 새 court 칸을 만듭니다.
-- (matches 표를 다시 만들지 않으므로 경기 기록·대진표 연결은 그대로 유지됩니다.)
-- 기존 경기는 장소를 알 수 없으므로 모두 '기타'로 설정되고, 예전 코트 종류는 surface_old 칸에 남습니다.
ALTER TABLE matches RENAME COLUMN court TO surface_old;
ALTER TABLE matches ADD COLUMN court TEXT NOT NULL DEFAULT '기타'
  CHECK (court IN ('강일', '해비치', '서테클', '광나루', '기타'));
