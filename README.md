# CANVAS·SURVIVORS — LLM Model Compare

![CANVAS·SURVIVORS](./og.png)

하나의 사양([`TECH-DEMO.md`](./TECH-DEMO.md))을 6개 LLM이 각각 구현한 캔버스 2D 퍼포먼스 데모 모음.

라이브: https://surviver-game-llm-comapre.vercel.app/

## 개요

뱀파이어 서바이버 스타일의 캔버스 2D 게임이다. 시간이 지날수록 적·투사체·젬·파티클이
누적되어 부하가 증가하고, 좌상단 프로파일러가 FPS·프레임 작업시간(ms)·객체 수를 측정한다.
게임성보다 부하 곡선과 측정이 목적이다.

빌드 도구·외부 라이브러리·네트워크 의존성이 없다. `index.html`만 열면 동작한다.

각 모델은 같은 사양을 받았으나 스프라이트, 스폰 곡선, 충돌 처리, 프로파일러 UI에서 구현이 다르다.

## 모델별 구현

| # | 모델 | 구현 타이틀 | 링크 |
|---|------|-------------|--------|
| 01 | Claude Opus 4.8 | Canvas Perf Demo — Survivors | [열기](https://surviver-game-llm-comapre.vercel.app/opus-4.8/) |
| 02 | DeepSeek V4 Pro | Canvas Perf Demo — Vampire Survivors Style | [열기](https://surviver-game-llm-comapre.vercel.app/deepseek-v4-pro/) |
| 03 | GLM-5.2 | Canvas Perf Demo — Vampire Survivors | [열기](https://surviver-game-llm-comapre.vercel.app/glm-5.2/) |
| 04 | GPT-5.5 | Canvas Survival Perf Demo | [열기](https://surviver-game-llm-comapre.vercel.app/gpt-5.5/) |
| 05 | Kimi K2.7 Code | Vampire Survivors-style Canvas Tech Demo | [열기](https://surviver-game-llm-comapre.vercel.app/kimi-k2.7-code/) |
| 06 | Qwen3.7 Max | Canvas Survivor — Performance Tech Demo | [열기](https://surviver-game-llm-comapre.vercel.app/qwen3.7-max/) |

## 조작

- 데스크탑: 마우스 커서를 추종한다(클릭 불필요).
- 모바일: 터치·드래그하는 동안 그 지점을 추종한다.
- 플레이어는 일정 간격으로 가장 가까운 적을 자동 발사한다. 메뉴는 시작 / 다시하기뿐이다.

## 구조

```
llm-model-compare/
├─ index.html          # 루트 인덱스. 6개 데모로 연결
├─ og.png              # Open Graph 이미지 (1200×630)
├─ TECH-DEMO.md        # 공통 사양
├─ README.md
│
├─ opus-4.8/           # 모델별 디렉토리: index.html + style.css + game.js + og.png
├─ deepseek-v4-pro/
├─ glm-5.2/
├─ gpt-5.5/
├─ kimi-k2.7-code/
└─ qwen3.7-max/
```

각 모델 디렉토리는 독립 실행 데모이며, 개별 주소(`/opus-4.8/` 등) 공유에 대응하는
OG 태그와 `og.png`를 포함한다.

## 실행

```bash
# index.html 직접 열기
open index.html

# 또는 로컬 서버
python3 -m http.server 8000   # http://localhost:8000
npx serve .
```

## 기술 스택

- HTML5 Canvas 2D / ES2020 / CSS3
- 단일 페이지, 단일 캔버스, 단일 `requestAnimationFrame` 루프
- 외부 의존성 없음. Vercel 정적 배포(`/<model>/` → `<model>/index.html`)

## 디자인

레트로 도트(픽셀) 룩, 다크 네온 테마, CRT 스캔라인. 스프라이트는 문자 그리드를
오프스크린에 프리렌더한 뒤 `drawImage`로 nearest-neighbor 확대한다. 상세는 [`TECH-DEMO.md`](./TECH-DEMO.md) 참고.
