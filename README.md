# 🐣 小雞遊樂園 Chick Park

一起在線上冒險、生活的 3D 小雞遊樂園網頁遊戲。電腦和手機的瀏覽器都能玩，不用安裝。

## 目前可以玩什麼（第 1 階段：多人廣場）

- **選角色**：麻糬、毛球、蛋殼寶寶三種造型，5 種顏色，蝴蝶結、草帽、眼鏡、耳機等配件
- **多人同島**：大家自動分配到同一座島，每座島約 40 隻小雞，客滿會開新島；「邀請朋友」連結可以讓朋友到同一座島
- **互動設施**（走近後按右下角大按鈕，電腦也可按 E）
  - 🥁 爵士小舞台：打鼓，附近的小雞都聽得到鼓聲
  - 😴 午睡草地：躺進鳥巢睡覺
  - 💆 小雞 SPA：按摩
  - 🪑 鳥巢會議室、飲料店座位：坐下
  - 🧋 啾啾茶飲：點飲料，拿著邊走邊喝
- **社交**：快捷用語、文字聊天（會自動過濾）、5 種表情動作
- **安全**：聊天過濾髒話、網址、電話和社群帳號；發言頻率限制；點別的小雞可以封鎖或檢舉，被 3 位不同玩家檢舉會自動禁言 10 分鐘
- **操作**：電腦用 WASD／方向鍵，手機用虛擬搖桿；拖曳轉鏡頭、滾輪或雙指縮放

## 技術架構

| 部分 | 技術 |
|---|---|
| 3D 畫面 | [Three.js](https://threejs.org/) + TypeScript，用 Vite 打包 |
| 網頁託管 | Cloudflare Workers 靜態資源 |
| 即時連線 | Cloudflare Durable Objects，一座島一個物件，使用 WebSocket Hibernation（沒人說話時不計費） |
| 分島 | `Lobby` Durable Object 記錄各島人數，分配新玩家 |

```
src/
  client/   瀏覽器端：角色、場景、操作介面、連線
  shared/   前後端共用：地圖配置、訊息格式、聊天過濾
  worker/   Cloudflare Worker：Lobby 與 Island Durable Objects
tests/      聊天過濾單元測試、多人連線整合測試
```

伺服器負責驗證所有動作：位置限制在島上、設施一次只能一隻小雞使用、要走近才能互動、飲料只能在飲料店點。

## 在自己電腦上執行

需要 Node.js 20 以上。

```bash
npm install
npm run dev
```

打開 http://localhost:8787 。用兩個瀏覽器視窗就能測試多人。

改了前端程式碼後，先停掉 `npm run dev`，再重新執行一次（它會先重新打包）。

### 測試

```bash
npm run typecheck
npm test
```

多人連線測試需要先開著 `npm run dev`，再用另一個終端機執行：

```bash
BASE=http://127.0.0.1:8787 node --test tests/multiplayer.test.mjs
```

## 部署到 Cloudflare（免費方案即可）

**方法一：用指令部署**

```bash
npx wrangler login
npm run deploy
```

完成後會得到一個 `https://chick-park.<你的帳號>.workers.dev` 網址。

**方法二：連結 GitHub 自動部署**

1. 到 Cloudflare 後台 → Workers & Pages → Create → Import a repository，選這個 repo
2. Build command 填 `npm run build`，Deploy command 填 `npx wrangler deploy`
3. 之後每次推到 `main` 分支就會自動部署

### 免費額度

Durable Objects 免費方案每天有 10 萬次請求，玩家送出的 WebSocket 訊息 20 則算 1 次。遊戲只在小雞移動時傳送位置（每秒最多約 9 次），所以剛上線時的玩家量用免費方案就夠。人多之後可以升級到 Workers 付費方案（每月 5 美元起）。

### 檢舉紀錄

檢舉會存在各島 Durable Object 的儲存空間（`report:` 開頭的鍵）。第 3 階段會加上管理後台來查看與處理。

## 開發路線

| 階段 | 內容 |
|---|---|
| ✅ 1 | 多人廣場：選角色、走動、聊天、表情、打鼓、睡覺、按摩、坐下、飲料店、封鎖與檢舉 |
| 2 | 生活系統：需求值、日夜循環、玉米幣、打工小遊戲（打鼓、按摩、手搖飲調製） |
| 3 | 帳號與小屋：登入存檔、布置小屋、商店、管理後台 |
| 4 | 冒險第一章：任務、島上居民、迷霧森林、收集圖鑑 |
| 5 | 社交深化：好感度、雙人動作、好友、拍照 |
| 6+ | 更多章節、季節活動、自創飲料 |
