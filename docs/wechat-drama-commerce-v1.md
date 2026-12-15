# ClipForge 微信视频号剧情带货 V1.0（开发分支）

## 目标与边界

- 商品范围：食品饮料、家居日用。
- 生产方式：DeepSeek 商品分析/脚本 + HappyWan 云端视频生成 + ClipForge 本地合成/质检。
- 目标产能：每日最多 10 次新建批量视频生产尝试（可通过环境变量调整）。
- 发布方式：人工审核、人工发布到微信视频号。
- 收益数据：人工从视频号/小店后台录入；当前版本不调用微信视频号私有发布、订单或佣金 API。

## Windows 本地部署

要求：
- Windows 10/11 x64
- Node.js 20 或更高版本
- pnpm 10 或更高版本
- FFmpeg/FFprobe：桌面打包版本按项目现有 Electron 资源配置；开发环境按仓库原有说明安装。

首次启动：
~~~powershell
corepack enable
pnpm install --frozen-lockfile
pnpm dev
~~~

生产构建与桌面打包：
~~~powershell
pnpm lint
pnpm test
pnpm build
pnpm dist
~~~

首次启动后，ClipForge 使用原有 SQLite 数据库和 Electron 用户数据目录，不要手动删除 data 或 %APPDATA%\ClipForge\data。

## 服务配置

### DeepSeek

在「设置」→ LLM 中配置 DeepSeek 的 OpenAI-compatible Base URL、API Key、模型名。Key 仅保存在本机设置中，不要提交到 Git 或发送到聊天。

### HappyWan

在「设置」→ AI 视频供应商中启用 HappyWan，配置：
- API Key：百炼控制台 API Key
- Base URL：当前地域的业务空间专属 Endpoint，例如 https://<WorkspaceId>.cn-beijing.maas.aliyuncs.com/api/v1
- 模型：happywan 或 happywan-prime；happywan-prime-us 仅用于支持该模型的美国地域。

模型、Endpoint、Key 必须属于同一地域。不要填写 dashscope.aliyuncs.com。连接测试使用只读任务查询探测，不会提交视频生成任务。

### 每日额度

默认每日最多创建 10 个批量视频任务条目（失败尝试也计入额度，避免无限重试产生意外费用）。可在 Windows 启动前设置：
~~~powershell
$env:CLIPFORGE_DAILY_VIDEO_LIMIT="10"
pnpm start
~~~
额度按运行电脑的本地日历日统计。单次批量任务也不能超过配置额度。

## 生产操作流程

1. 在商品库添加商品，类别选择「食品」或「家居」。
2. 上传清晰商品图，填写真实商品描述、目标人群、售价。
3. 填写佣金比例、商品推广链接，以及可核实的商品事实（配料、规格、材质、认证、使用限制等）。
4. 在批量出片中选择商品、真人/剧情风格和时长，生成脚本并生产视频。
5. 逐条审核剧情、商品外观、事实陈述、声音、字幕、竖屏比例和成片质量。
6. 对符合要求的成片人工下载/发布到视频号，按平台要求添加商品链接与 AIGC 标识。
7. 发布后进入「发布登记」，选择项目并录入播放、点击、订单、退款、成交额和实际佣金。
8. 在「收益分析」比较商品和视频表现。以平台实际结算佣金为准，不用商品佣金率估算已实现收入。

## HappyWan 任务归档

- 提交付费任务后先将 provider task ID 写入现有 ai_tasks 表，再轮询任务状态。
- 成功后立即下载视频到本地 uploads/generated/happywan，通过 /api/files/generated/happywan/... 播放。
- 本地归档失败时保留远程 URL，并将任务标记为需要恢复；恢复时先查询原任务，不重复创建付费生成任务。
- HappyWan 任务 ID 和结果 URL 有效期有限，建议生成后立即归档，不要把远程 URL 当作长期素材地址。

## V1 验收清单

- [ ] Windows 本机安装依赖成功，pnpm lint、pnpm test、pnpm build 全部通过。
- [ ] HappyWan 只读连接探测成功。
- [ ] 使用真实 API Key 完成一条低成本试生成，并确认任务 ID 落库。
- [ ] 任务轮询成功，成片下载到本地 uploads/generated/happywan。
- [ ] 模拟任务轮询中断，重启后能恢复原任务，不会再次提交生成。
- [ ] 模拟归档失败，任务中心可见待恢复状态，重试归档后得到本地 URL。
- [ ] 商品库新增、编辑、刷新重开后佣金率、推广链接、事实依据仍存在。
- [ ] 食品/家居剧情脚本引用商品事实，不编造功效、认证、销量、评价和折扣。
- [ ] 每日批量生产达到上限后，服务端拒绝超额新任务。
- [ ] 生成 9:16 视频并检查声音、字幕、商品外观和人物连续性。
- [ ] 人工审核后发布到视频号，手动录入平台数据，收益页正确汇总。
- [ ] 旧数据库升级迁移成功，原项目、商品、角色和成片不丢失。

## 当前限制

V1 不自动登录或发布到微信视频号，不自动获取视频号订单/佣金数据，不保证 AI 真人角色跨镜头绝对一致。以上能力必须通过人工发布/平台数据回填或后续正式授权的开放平台接口实现。

## 发布数据校验补充（V1）
- 服务端统一校验发布登记请求；无效 JSON、负数、非整数计数、超范围金额、非法链接、错误币种和不支持的平台直接返回 400，不再静默改写成 0 或空链接。
- 播放/互动/订单/退款字段必须为非负整数；金额最多两位小数且不得超过 10 亿元。
- 发布链接必须是有效 HTTP(S) URL，不允许用户名/密码凭据；最大 2048 字符。
- 中国大陆 V1 仅接受 CNY，防止不同币种被直接相加造成错误收益总额。
- 支持平台：微信视频号、抖音、小红书、快手。
- 新增纯函数校验测试：`src/lib/publish-metrics-validation.test.ts`。
