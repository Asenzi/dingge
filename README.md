# 欢唱订歌平台

包含微信小程序客户端与歌手端、Node.js API 和若依 Vue 管理界面。

## 目录

- `front/`：微信原生小程序，包含客户下单和歌手申请、履约功能。
- `backend/`：Node.js + Express + MySQL API。
- `management-ui/`：若依 Vue 3 管理界面，连接 Node.js 后端。
- `docs/`：项目说明。

## 本地运行

1. 准备 Node.js 22 和 MySQL，参考 `backend/README.md` 初始化数据库及 `backend/scripts/` 中的迁移脚本。
2. 复制 `backend/.env.example` 为 `backend/.env`，填写自己的数据库和微信配置。
3. 在 `backend/` 执行 `npm ci` 和 `npm start`。
4. 在 `management-ui/` 执行 `npm ci` 和 `npm run dev -- --host 127.0.0.1 --port 5173`。
5. 使用微信开发者工具导入 `front/`，按环境修改 API 地址和小程序 AppID。

管理账号在后端首次启动时生成于本地 `backend/.mysql/management-login.txt`。该文件不上传。

## 测试

在 `backend/` 执行 `npm test`。配置本地测试数据库后，可执行 `node --env-file=.env scripts/check-business-api.cjs` 和 `node --env-file=.env scripts/check-order-payment.cjs`。集成测试事务回滚，支付服务使用模拟结果，不验证真实资金交易。

## 配置与上线

仓库不包含真实密钥、数据库内容或本地登录凭据。微信支付需要商户号、证书序列号、商户私钥、公钥 ID 与公钥文件、API v3 密钥及公网 HTTPS 通知地址。

上传 GitHub 仅托管源代码；小程序发布和服务器部署需单独完成。生产环境应使用 HTTPS，并在微信平台配置对应域名。
