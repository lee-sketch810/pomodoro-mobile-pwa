# Pomodoro Mobile PWA

PC용 포모도로 앱과 별개로 만든 스마트폰 홈화면 설치형 PWA입니다.

## 실행

```powershell
cd "D:\AI 프로그램\(codex)\pomodoro-mobile-pwa"
python -m http.server 8790 --bind 0.0.0.0
```

같은 Wi-Fi에 연결된 스마트폰에서 PC의 로컬 IP와 포트로 접속합니다.

예:

```text
http://192.168.0.10:8790/
```

Chrome/Edge Android에서는 메뉴에서 `홈 화면에 추가` 또는 `앱 설치`를 누르면 됩니다.

## 기능

- 집중, 짧은 휴식, 긴 휴식 모드
- 각 모드별 1분 단위 시간 조절
- 설정 자동 저장
- 마지막 10초 tick sound
- 완료음
- 지원 브라우저에서 진동
- 오프라인 캐시
- 
- Android 설치용 192/512 아이콘

## 참고

스마트폰 브라우저 정책상 소리는 사용자가 `Sound` 버튼을 한 번 눌러 활성화한 뒤 안정적으로 재생됩니다.
