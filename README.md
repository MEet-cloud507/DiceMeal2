# DiceMeal

「今天吃什么」——前后端分离的菜谱与双人协作应用：随机抽菜、菜谱浏览、收藏与评论、做饭模式，以及「一起吃什么」双人流程（绑定、选菜、分工、同步备菜/做菜、亲密时刻、卡券与外卖匹配等）。

## 技术栈

| 端 | 技术 |
|----|------|
| 前端 `web` | Vue 3、Vite 5、Vue Router、Pinia、Element Plus、Axios、Marked |
| 后端 `backend` | Node.js、Express、Prisma、SQLite、JWT（bcryptjs）、Multer |

## 功能概览

- **首页**：自己做 / 不想自己做（外卖）两种随机抽菜动画，快捷进入双人模式。
- **菜谱**：列表、详情、收藏、浏览历史；支持口味偏好（辣度、素食、过敏原等，见用户资料）。
- **做饭与技巧**：做饭模式、小贴士等页面。
- **账号**：注册、登录（JWT），个人资料。
- **双人模式**（`/pair` 起）：邀请码绑定、双人选菜与做菜会话、分工与步骤同步、完成页与「双人空间」、亲密时刻、卡券钱包、「不想自己做」时的双人外卖匹配等；部分路由带流程锁定，避免误跳出会话。

菜谱静态数据与图片位于前端 `web/public`（如 `data/recipes.json`、`images/`）。

## 仓库结构

```
DiceMeal2/
├── web/                 # 前端
├── backend/             # 后端 API 与 Prisma
│   ├── prisma/          # schema、migrations、dev.db（本地开发）
│   ├── routes/
│   └── middleware/
└── README.md
```

## 快速启动

### 后端

```bash
cd backend
npm install
```

在 `backend` 下创建 `.env`：

```env
DATABASE_URL="file:./prisma/dev.db"
PORT=5000
JWT_SECRET="replace-with-a-strong-secret"
```

说明：`JWT_SECRET` 用于签发与校验登录 token，**生产环境务必使用高强度随机字符串**，勿提交到版本库。

```bash
npx prisma generate
npx prisma migrate dev
npm run dev
```

默认 API 地址：`http://localhost:5000`。

### 前端

```bash
cd web
npm install
npm run dev
```

默认开发地址：`http://localhost:3000`（以 Vite 控制台输出为准）。

### 生产构建（前端）

```bash
cd web
npm run build
```

产物在 `web/dist`，需由静态服务器或网关与后端一同部署。

## 分享与部署

- **源码协作**：私有仓库加协作者，或打包 zip。
- **可运行版本**：部署前后端后提供访问网址；注意配置环境变量与 HTTPS（生产 JWT 与 Cookie 策略）。
