-- ELO 최소값 0 적용: 저장된 ELO 계산값을 비워서, 배포 후 처음 화면을 열 때 앱이 모든 경기를 새 규칙(0 미만 불가)으로 다시 계산하게 함
UPDATE matches SET exp_a = NULL;
