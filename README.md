# 별서재

책을 쓰며 모은 자료와 저작권이 끝난 고전을 휴대폰에서 전자책처럼 읽는 개인 서재 앱입니다.

- `texts/` — 저작권 보호기간이 끝난 작품 원문(한국 기준, 저자 사망 후 70년 경과)
- `data/catalog.json` — 참고 도서의 서지 정보와 소개 링크(본문 없음)
- 개인 자료는 이 저장소에 없습니다. 앱의 "내 자료 불러오기"로 각자 기기에만 불러옵니다.
- 사진으로 담은 책은 그 기기에만 저장되며 어디에도 전송되지 않습니다.

## 휴대폰에 설치
이 저장소의 GitHub Pages 주소를 휴대폰 브라우저로 열고 "홈 화면에 추가"를 누릅니다.

## 사용한 오픈소스
- tesseract.js 5.1.1 (Apache-2.0) — `lib/ocr/`
- marked 4.3.0 (MIT), DOMPurify 3.0.6 (Apache-2.0/MPL-2.0) — `lib/`
- 고운바탕·고운돋움, 나눔명조 (SIL OFL 1.1) — `lib/fonts/`
- Noto Serif KR 옛한글 자모 부분 글꼴 (SIL OFL 1.1) — `lib/fonts/old-hangul/`

## 본문 출처
`texts/`의 본문은 저작권 보호기간이 끝난 작품이며, 대부분 [위키문헌](https://ko.wikisource.org)에서 가져와 장을 나누고 꾸밈 기호를 지웠습니다. 위키문헌 본문은 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.ko)에 따라 같은 조건으로 제공합니다. 책마다 원문 주소는 앱의 첫 쪽과 `data/catalog.json`에 있습니다.
