-- 경기 당시(경기 직전) 각 선수의 ELO 포인트 기록
-- 기존 경기는 비어 있는 상태(NULL)로 추가되고, 배포 후 처음 화면을 열 때 앱이 모든 경기를 시간순으로 계산해 채웁니다.
ALTER TABLE match_players ADD COLUMN elo_before REAL;
