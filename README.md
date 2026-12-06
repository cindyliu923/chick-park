# 🐣 小雞遊樂園 Chick Park

一起在線上冒險、生活的 3D 小雞遊樂園網頁遊戲。電腦和手機的瀏覽器都能玩，不用安裝。

- **可以玩什麼** → [docs/FEATURES.md](docs/FEATURES.md)
- **開發計畫** → [docs/ROADMAP.md](docs/ROADMAP.md)
- **安全、費用、登入金鑰、後台** → [docs/SECURITY.md](docs/SECURITY.md)
- **美術風格與細節要求** → [STYLE.md](STYLE.md)
- **遠景圖怎麼做的** → [docs/SCENERY.md](docs/SCENERY.md)

## 技術架構

| 部分 | 技術 |
|---|---|
| 3D 畫面 | [Three.js](https://threejs.org/) + TypeScript，用 Vite 打包 |
| 網頁託管 | Cloudflare Workers 靜態資源 |
| 即時連線 | Cloudflare Durable Objects，一座島一個物件，WebSocket Hibernation（沒人說話時不計費） |
| 分島、統計、帳號 | `Lobby`、`Stats`、`Accounts` Durable Objects |

```
src/
  client/   瀏覽器端：角色、場景、操作介面、連線
  shared/   前後端共用：地圖配置、訊息格式、聊天過濾、球類規則
  worker/   Cloudflare Worker：島、分島、統計、登入
tests/      聊天過濾單元測試、多人連線整合測試
admin/      管理後台頁面
docs/       說明文件
```

伺服器驗證所有動作：位置、設施使用、物品、球類擊球、泰拳出招都由伺服器判定，沒有一直在跑的遊戲迴圈。

## 在自己電腦上執行

需要 Node.js 20 以上。

```bash
npm install
npm run dev
```

打開 http://localhost:8787 ，用兩個瀏覽器視窗就能測試多人。改了前端程式碼後，先停掉 `npm run dev` 再重新執行（它會先重新打包）。

```bash
npm run typecheck
npm test
```

多人連線測試要先開著 `npm run dev`，再用另一個終端機執行：

```bash
BASE=http://127.0.0.1:8787 node --test tests/multiplayer.test.mjs
```

## 部署到 Cloudflare（免費方案即可）

連結 GitHub 自動部署：Cloudflare 後台 → Workers & Pages → Create → Import a repository，Build command 填 `npm run build`，Deploy command 填 `npx wrangler deploy`，之後推到 `main` 就會自動部署。

或用指令部署：

```bash
npx wrangler login
```
```bash
npm run deploy
```

登入功能和後台需要的金鑰請看 [docs/SECURITY.md](docs/SECURITY.md)。
