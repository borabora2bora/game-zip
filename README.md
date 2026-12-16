# game.zip v0.1
모바일 우선 정적 웹사이트. 게임은 아직 연결하지 않았습니다.

## 미리보기
public/index.html을 브라우저로 엽니다. 외부 라이브러리와 폰트가 필요하지 않습니다.

## Cloudflare Workers 배포
Node.js 설치 후 프로젝트 루트에서 아래 명령을 실행합니다.

```sh
npx wrangler login
npx wrangler deploy
```

또는 GitHub 저장소에 이 프로젝트의 파일을 업로드하고 Cloudflare Workers에서 저장소를 연결합니다. 빌드 단계는 필요하지 않으며 배포 명령은 `npx wrangler deploy`입니다. Worker 이름은 game-zip입니다. 계정의 workers.dev 주소는 배포 후 확인하세요.

## 게임 추가
public/games/ 아래에 개별 게임 폴더를 만들고, index.html의 준비 중 카드를 실제 게임 이름, 이미지와 링크로 교체합니다. 게임 실행 방식과 저장 기능은 게임 소스를 확인한 뒤 연결합니다.
