-- 경기 저장 시점의 기온(°C, 소수 1자리). 날씨 서비스 응답이 없으면 비어 있음(NULL).
-- 이 파일 적용 전에 입력된 경기는 기온 정보가 없습니다.
ALTER TABLE matches ADD COLUMN temperature REAL;
