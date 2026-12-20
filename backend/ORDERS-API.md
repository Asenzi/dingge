# 我的订单

先导入 orders.sql。本机已完成。

- GET /api/orders?view=user或singer&status=all&page=1：用户只查本人订单；歌手只查分配给自己的演出。每页20条。
- POST /api/orders/:id/actions?view=user：{action:cancel}，仅未支付订单可取消。
- POST /api/orders/:id/actions?view=singer：{action:accept/arrive/complete}，依次从 assigned→accepted→arrived→completed；鉴权、行锁与状态检查保证不可越权或跳步。
- GET /api/admin/orders：管理员最近200条订单。
- POST /api/admin/orders/:id/dispatch：管理员安排已支付订单给订单指定歌手（需歌手启用）。管理接口使用 ADMIN_API_TOKEN。

状态：unpaid待支付、paid待安排、assigned待确认、accepted待到场、arrived演出中、completed已完成、cancelled已取消、refunding退款中、refunded已退款。

歌手视图不返回用户支付金额，避免将订单金额当作歌手收入。未实现歌手结算及退款执行，因此页面不提供相关按钮。

正式下单、微信支付回调尚未接入，不能通过普通接口将订单标记为已支付。当前确认订单页面仍创建本机演示记录，已按用户隔离，在订单页单列标识“演示记录”，不进入歌手派单数据。旧未分用户存储的记录不迁移，以免归属错误。

页面包含登录提示、空状态、错误重试、下拉刷新和分页。歌手可以切换“我的点播”与“演出订单”。没有进行端到端测试。
