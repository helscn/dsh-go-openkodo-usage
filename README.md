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

- 一整条 19 格，覆盖最近 7 天，左侧较早。
- 状态页原始数据是 56 个 3 小时桶；App 的单个文本节点最多容纳 32 段着色文字，且块字符为全宽（1em），56 格在手机上一行放不下。因此每 3 个桶合并成一格（9 小时），取该时段最差状态：中断 > 降级 > 正常。
- 颜色与状态页一致：正常 `#3dd68c`、性能降级 `#f5a623`、服务中断 `#f25555`。App 会按当前主题校正文字对比度，实际色值可能略有差异。
- 只显示：推理总网关（`inference_api`）+ 账号订阅的套餐通道（Lite/Go/Pro、Max/Ultra、按量付费之一）。控制台相关状态不显示。
- 状态与用量一起每分钟自动刷新。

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
