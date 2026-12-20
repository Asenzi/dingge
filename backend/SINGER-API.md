# 歌手及曲目接口

普通接口使用用户登录凭证；管理接口使用后端 .env 中 ADMIN_API_TOKEN 作为 Bearer 凭证，仅用于受信任的管理员工具，禁止放进小程序。当前没有管理员可视化页面。

初始化依次导入 schema.sql、singer-applications.sql、singer-business.sql。本机已完成。

|方法|路径|说明|
|---|---|---|
|POST|/api/singer-applications|首次申请，name/phone/city/styles/bio|
|GET|/api/singer-applications/me|本人申请状态及最近审核原因|
|PUT|/api/singer-applications/me|仅被拒申请可重新提交|
|GET|/api/singer/me|本人歌手资料（无资格返回 null）|
|GET|/api/admin/singer-applications?page=1|管理员查看申请，每页50条|
|POST|/api/admin/singer-applications/:id/review|{decision:approved或rejected,reason:审核原因}；拒绝必须原因|
|GET|/api/singer/tracks|歌手本人曲目，最近200条|
|POST|/api/singer/tracks|新增曲目：title/artist/style/description|
|PUT|/api/singer/tracks/:id|修改本人曲目，重新进入待审核|
|DELETE|/api/singer/tracks/:id|删除本人曲目|
|GET|/api/admin/tracks|管理员查看最近200条曲目|
|PATCH|/api/admin/tracks/:id|管理员审核与定价：{status:published或rejected,price_cents:正整数}|

审核通过在同一事务创建歌手身份，并记录审核日志；重复审核返回409。普通用户不能设置身份、价格或发布状态。新曲目价格为空，待管理员定价；修改后重新待审。禁用歌手不能管理曲目。

上传指提交歌曲资料，目前不含音频、视频或封面文件上传。前台首页及歌手详情仍使用原有演示数据，本次没有替换成新曲目数据源。申请审核和上传流程未进行端到端测试。
