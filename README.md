# 고기량 · 원가 계산기 (meat-calc)

캠핑·홈파티 고기량과 정육·외식 수율 원가율을 한 페이지에서 계산하는 정적 웹 도구입니다.
백엔드 없이 HTML/CSS/JS만으로 동작하며, 모든 계산은 브라우저 안에서만 이루어집니다.

- 라이브: https://ronkoai.github.io/meat-calc/
- 탭 1 `#camping` — 캠핑·홈파티 고기량 계산기 (성인/어린이 인원, 식사 스타일, 부위 조합 → 부위별 구매량 + 곁들임 가이드 + 단톡방 복사)
- 탭 2 `#cost` — 정육·외식 수율·원가율 계산기 (매입 단가, 수율/로스율, 부위자재비, 1인분 중량, 목표 원가율 → 실사용 원가·권장 판매가·마진·원가율 시뮬레이션)

## 파일

| 파일 | 역할 |
| --- | --- |
| `index.html` | 마크업, 메타/OG/JSON-LD, 현장 팁·FAQ 본문 |
| `styles.css` | 차콜·아이보리·버건디 팔레트, 반응형 레이아웃 |
| `app.js` | 탭 전환(해시), 계산 로직, 프리셋, 클립보드 복사 |
| `robots.txt`, `sitemap.xml` | 검색 노출용 |

## 광고 슬롯

`index.html`의 `<!-- AD_SLOT_TOP -->`, `<!-- AD_SLOT_BOTTOM -->` 주석 위치에 광고 코드를 넣습니다.
현재는 화면에 아무것도 그리지 않습니다.

## 로컬 확인

```bash
cd projects/meat-calc
python3 -m http.server 8080
# http://localhost:8080/
```

## 갱신

```bash
git add -A && git commit -m "..." && git push origin main
```

GitHub Pages(`main` 브랜치 루트)가 자동으로 다시 배포합니다.
