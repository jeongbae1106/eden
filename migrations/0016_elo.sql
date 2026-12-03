-- ELO 포인트 저장
--  members.elo        : 선수의 현재 ELO 포인트 (기간과 관계없이 계속 누적, 시작 500)
--  matches.exp_a/exp_b: 그 경기 직전 기준 A팀/B팀 기대승률 (0~1)
--  matches.elo_delta_a/elo_delta_b: 그 경기로 A팀/B팀 선수 각자의 ELO가 변한 양
-- 기존 경기는 비어 있는 상태(NULL)로 추가되고, 배포 후 처음 화면을 열 때 앱이 모든 경기를 시간순으로 계산해 채웁니다.
ALTER TABLE members ADD COLUMN elo REAL NOT NULL DEFAULT 500;
ALTER TABLE matches ADD COLUMN exp_a REAL;
ALTER TABLE matches ADD COLUMN exp_b REAL;
ALTER TABLE matches ADD COLUMN elo_delta_a REAL;
ALTER TABLE matches ADD COLUMN elo_delta_b REAL;
