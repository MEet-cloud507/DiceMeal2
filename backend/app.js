const express = require('express');
const cors = require('cors');
require('dotenv').config();
const path = require('path');
const authRoutes = require('./routes/auth');
const favoriteRoutes = require('./routes/favorites');
const reviewRoutes = require('./routes/reviews');
const agentRoutes = require('./routes/agent');
const pairModeRoutes = require('./routes/pairMode');

const app = express();

// CORS配置
const corsOptions = {
  origin: process.env.NODE_ENV === 'production' 
    ? ['http://localhost:5173', 'http://127.0.0.1:5173'] // 生产环境限制特定源
    : '*', // 开发环境允许所有源
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
};

app.use(cors(corsOptions));
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// 添加请求日志
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
  next();
});

// 路由
app.use('/api/auth', authRoutes);
app.use('/api/favorites', favoriteRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/agent', agentRoutes);
app.use('/api', pairModeRoutes);

// 启动服务器，固定在端口5000运行
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`服务器运行在端口 ${PORT}`);
});
