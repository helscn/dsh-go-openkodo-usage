# dsh-go-openkodo-usage

在 dsh-go 原生面板中查看 OpenKodo 套餐用量（月度、5 小时、7 天）和推理通道的可用状态。

这是一个 dsh-go 原生插件，不依赖浏览器；API Key 只保存在本机，不会出现在仓库或面板回显中。

## 功能

- 输入 OpenKodo API Key 后显示套餐用量
- 显示剩余额度、月度用量、5 小时窗口、7 天窗口
- 固定显示 **推理总网关** 和 **你的套餐通道** 两条状态，各带 7 天状态条带
- 支持刷新、打开状态页、断开连接

## 状态条带

数据来自状态页接口 `https://openkodo.ai/api/public/status`（即 https://openkodo.ai/status 的数据源）。

- **56 格，每格 3 小时，与状态页完全一致**，左侧较早，覆盖最近 7 天。
- 条带是插件现场绘制的 PNG（`lib/strip.js`，用 Node 内置 zlib，无额外依赖），以 data URI 推给面板。
  之所以用图片：App 的单个文本节点最多容纳 32 段着色文字，且块字符为全宽 1em，56 格无法用文字在手机上一行画完。
- 格间留 3px 透明间隙、每天边界 7px，卡片背景透出，浅色和深色主题都正常；颜色为状态页原色，不受文字对比度校正影响。
  正常 `#3dd68c`、性能降级 `#f5a623`、服务中断 `#f25555`。
- 图片带 `alt` 读屏摘要（例如「近 7 天：2 格中断，9 格降级」）。
- 只显示：推理总网关（`inference_api`）+ 账号订阅的套餐通道（Lite/Go/Pro、Max/Ultra、按量付费之一）。控制台相关状态不显示。
- 状态与用量一起每分钟自动刷新；条带内容不变时复用已生成的图片。

## 安装

### dsh-go 手机版

```sh
cp -r . "$DSH_HOME/dsh-go/plugins/local-openkodo-usage"
dsh plugin --profile web add "$DSH_HOME/dsh-go/plugins/local-openkodo-usage"
```

### DSH Go Windows 桌面版

把本仓库目录复制到：

```text
%USERPROFILE%\.dsh\dsh-go\plugins\local-openkodo-usage
```

然后用桌面版的插件管理安装，或：

```powershell
dsh plugin --profile <当前 profile> add "$env:USERPROFILE\.dsh\dsh-go\plugins\local-openkodo-usage"
```

## 使用

1. 在输入框上方点击 **用量**，或在“全部功能”打开“OpenKodo 套餐用量”面板。
2. 填写 OpenKodo API Key 并点“连接”。
3. 密钥保存到：

```text
$DSH_HOME/dsh-go/private/openkodo-usage.json
```

文件权限为 0600；不会提交到仓库。插件不会回显密钥。

## 说明

- 用量数据来自 OpenKodo 的套餐用量接口，需要本机能访问该服务。
- 本项目与 OpenKodo 官方无隶属关系。
