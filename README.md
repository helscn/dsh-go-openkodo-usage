# dsh-go-openkodo-usage

在 dsh-go 原生面板中查看 OpenKodo 套餐用量（月度、5 小时、7 天）和当前推理通道的运行状态。

这是一个 dsh-go 原生插件，不依赖浏览器；API Key 只保存在本机，不会出现在仓库或面板回显中。

## 功能

- 输入 OpenKodo API Key 后显示套餐用量
- 显示剩余额度、月度用量、5 小时窗口、7 天窗口
- 显示账号套餐对应推理通道的可用状态（运行正常 / 性能降级 / 服务中断），附首字延迟与生成速度
- 支持刷新、断开连接

## 通道状态

状态取自状态页 `https://openkodo.ai/api/public/status`（即 https://openkodo.ai/status 的数据源）。
面板只显示账号套餐订阅的那一条推理通道：

| 套餐 | 显示的通道 |
|---|---|
| Lite / Go / Pro | Lite, Go & Pro (`tier_go_pro`) |
| Max / Ultra | Max & Ultra (`tier_max_ultra`) |
| 按量付费 | Pay-as-you-go (`tier_payg`) |

控制台（Console）相关状态不显示。状态每分钟随用量一起自动刷新。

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
