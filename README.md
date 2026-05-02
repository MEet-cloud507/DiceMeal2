# DiceMeal

前后端分离菜谱项目：

- `web`：Vue 3 + Vite
- `backend`：Express + Prisma + SQLite

## 快速启动

后端：

```bash
cd backend
npm install
```

创建 `backend/.env`：

```env
DATABASE_URL="file:./prisma/dev.db"
PORT=5000
JWT_SECRET="replace-with-a-strong-secret"
```

说明：`JWT_SECRET` 用于签发和验证登录 token，生产环境请使用高强度随机字符串。

继续执行：

```bash
npx prisma generate
npx prisma migrate dev
npm run dev
```

前端：

```bash
cd web
npm install
npm run dev
```

默认访问：

- 前端：`http://localhost:3000`
- 后端：`http://localhost:5000`

## 分享项目

- 发源码：私有仓库加协作者或直接发 zip
- 发可运行版本：部署后给网址
