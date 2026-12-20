# 订歌登录服务

Node.js 22+、Express 5、MySQL 8。

## 启动

1. 在 MySQL 导入 backend/schema.sql（建立 dingge 数据库、users 和 user_sessions）。
2. 在 backend 将 .env.example 复制为 .env，填写数据库连接和微信 AppSecret。AppID 必须与小程序一致。密钥只放后端，不发给小程序、不提交仓库。
3. 在 backend 执行 npm install，然后 npm start。
4. 修改 front/utils/config.js 的 apiBaseUrl。当前为开发工具本机地址 http://127.0.0.1:3001/api；真机使用可访问的服务地址，上线使用 HTTPS，并在微信后台配置 request 合法域名。开发工具使用 HTTP 本机地址需要在本地设置中关闭域名校验，仅限开发。

## 登录流程

小程序 wx.login → POST /api/auth/wechat → 微信 code2Session → 按 openid 自动注册或读取用户 → 生成7天随机凭证 → 小程序保存会话。数据库仅保存凭证 SHA-256 摘要。openid、AppSecret、session_key 不返回前端；session_key 当前不持久化。

- POST /api/auth/wechat：请求 {code}，返回 {token, expiresAt, user:{id,nickname}}。
- GET /api/auth/me：恢复、验证当前身份。
- PATCH /api/auth/me：请求 {nickname}，更新昵称。
- POST /api/auth/logout：撤销当前登录凭证。
- 除登录接口外，以上接口均使用 Authorization: Bearer <token>。

小程序个人中心每次显示都会恢复并请求验证身份。401或本地凭证过期会清理登录状态，网络故障显示错误并保留未过期凭证。退出登录撤销后端会话，成功后清除本地状态。旧演示标记 dingge_login 不再生效。

昵称存数据库；头像暂保存在设备端，并按用户ID隔离。地址仍为本地数据，也按用户隔离；后续头像上传、地址与订单的服务端存储需另行接入。现有订单及支付仍为演示逻辑，本次未改造为正式交易接口。

## 部署注意

生产使用 HTTPS。反向代理部署时，应按实际可信代理配置 Express trust proxy，以确保限流识别真实来源；不要直接信任所有转发头。定期清理 user_sessions 中过期记录。客户端缓存不能作为后端授权依据，后续所有订单等私人接口都必须复用服务端鉴权。

本次没有进行真实微信、数据库端到端联调；需要先完成以上环境配置。

参考：https://developers.weixin.qq.com/miniprogram/dev/framework/open-ability/login.html
Express 错误处理：https://expressjs.com/en/guide/error-handling/

## 当前本机配置
本机 MySQL 实例绑定 127.0.0.1:3308，数据库 dingge，业务账号 dingge_app。随机密码已写入 .env，管理员凭证保存在被忽略的 .mysql/admin.json；不要公开这些文件。独立数据目录为 backend/.mysql/data，不影响原 MySQL 安装的数据。重启电脑后先运行 backend/start-local-db.ps1，再在 backend 执行 npm start。该启动脚本依赖当前电脑的 MySQL 安装路径。


歌手入驻：导入 singer-applications.sql 后，登录用户可通过 POST /api/singer-applications 提交姓名、手机号、城市、风格和介绍。每个账号一条申请，初始 pending；由管理后台“歌手入驻审核”页面审核，通过后才上架。

## 管理后台
管理前端为 management-ui（RuoYi Vue3），登录接口由本服务的 /api/management 模拟，不使用 management-server（Spring Boot）。账号 admin，初始密码见被忽略的 .mysql/management-login.txt。管理会话存放在 management_sessions 表（只存令牌摘要，8 小时有效，后端重启不掉线）；新环境需先执行 node .mysql/setup-management.cjs 建表。浏览器只持有管理会话令牌，ADMIN_API_TOKEN 只在服务端使用。
