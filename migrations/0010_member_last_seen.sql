-- 회원이 마지막으로 앱을 사용한 시각 (하루에 한 번만 갱신). 대진표생성에서 '오늘 접속한 게스트'를 고를 때 사용
ALTER TABLE members ADD COLUMN last_seen_at TEXT;
