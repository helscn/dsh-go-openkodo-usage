# 发布同步（强制）

本插件的修改必须推送回 GitHub，不能只保留在本机 `~/.dsh`：

- 仓库：`helscn/dsh-go-openkodo-usage`（Public）
- 地址：https://github.com/helscn/dsh-go-openkodo-usage
- 本地镜像：`/root/workspace/github-push/dsh-go-openkodo-usage`

每次修改后，把变更同步到镜像目录，再提交并推送：

```sh
cd /root/workspace/github-push/dsh-go-openkodo-usage
git add .
git commit -m "Update OpenKodo usage plugin"
git push
```

推送后核对 GitHub 上的最新 commit。
