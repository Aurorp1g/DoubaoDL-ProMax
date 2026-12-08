# 发布工具

本目录存放维护版本号与发布流程的 PowerShell 脚本，仅供仓库维护者本地使用，不参与扩展构建。

| 脚本 | 作用 |
| --- | --- |
| `bump-version.ps1` | 只改版本号，不动 git |
| `release.ps1` | 改版本号 + 提交 + 打标签 + 推送 |

## 环境要求

- Windows PowerShell 5.1 或更高版本
- 已安装 Git，且 `git push` 凭证已配置（HTTPS 或 SSH 均可）
- 脚本会自动定位仓库根目录（脚本所在目录的上一级），因此可在任意路径调用

## 版本号来源

本项目的版本号只有 `package.json` 一个来源：

- `manifest.json` 中的 `"version"` 字段保持为空，构建时由 `vite.config.ts` 里的 `vite-plugin-static-copy` 读取 `package.json` 并注入到 `dist/manifest.json`。
- `src` 代码中通过 `__APP_VERSION__` 使用的版本同样在构建时从 `package.json` 注入。
- 因此只需改写 `package.json` 一处，扩展与油猴脚本的版本号都会随构建自动同步。

## bump-version.ps1

交互式改写版本号。

```powershell
.\scripts\bump-version.ps1
```

运行后提示输入版本号，`1.2.3` 与 `v1.2.3` 两种写法都可以（`v` 前缀会被自动去掉，写文件时不带 `v`）：

```
Enter version (e.g. 1.2.3 or v1.2.3): 0.2.0
Updated package.json
Version bumped to 0.2.0
```

也可以带参数调用，跳过交互输入（`release.ps1` 就是这样调用它的）：

```powershell
.\scripts\bump-version.ps1 -Version 0.2.0
```

### 改写的位置

脚本把需要修改的位置写死成一张表，以当前版本号为基准做**纯字面量替换**：

| 文件 | 被替换的内容 | 次数 |
| --- | --- | --- |
| `package.json` | `"version": "0.1.0"` | 1 |

`manifest.json` 不参与改写：它的 `version` 由构建注入，仓库内的源文件始终保持空值。

### 安全性

- **不使用正则**，只匹配完整且唯一的字面量，避免误伤相似内容
- **命中次数必须精确相等**，文件结构变动导致找不到或找到多处时直接中止
- **先检查后写入**：所有改动先在内存中完成，全部校验通过才落盘，任何一处失败都不会写入任何文件
- 版本号已等于目标时提示 `Version is already ..., nothing to do` 并退出，可重复执行

### 失败示例

```
Invalid version: abc (expected 1.2.3)
Cannot find '"version": "0.1.0"' in package.json, aborted, no file was written
```

## release.ps1

一条龙发布：改版本号 → 提交 → 打标签 → 推送。

```powershell
.\scripts\release.ps1
```

交互流程：

```
Enter version (e.g. 1.2.3 or v1.2.3): 0.2.0

Branch : main
Commit : chore: 版本更新至 v0.2.0
Tag    : v0.2.0
Push   : origin main, origin v0.2.0

Proceed? (y/N): y
```

确认后依次执行：

1. 调用 `bump-version.ps1 -Version 0.2.0` 改写版本号
2. `git add -A`
3. `git commit -m "chore: 版本更新至 v0.2.0"`
4. `git tag -a v0.2.0 -m "chore: 发布 v0.2.0"`
5. `git push origin <当前分支>`
6. `git push origin v0.2.0`

推送标签后会触发 [build-release.yml](../.github/workflows/build-release.yml)：自动测试、构建、打包 `extension.zip` 并创建 Release。

### 保护机制

- **工作区必须干净**：开始前检查 `git status`，存在未提交改动时直接中止，避免 `git add -A` 把无关文件一起提交
- **确认发生在改文件之前**：输入 `N` 或直接回车，磁盘上不会发生任何改动
- 当前处于 detached HEAD、或本地已存在同名标签时，直接中止
- 每一步都检查退出码，`add` / `commit` / `tag` / 两次 `push` 任一失败立即停止，避免出现"提交成功但标签没推上去"的中间状态
- 版本号改写后若工作区没有变化，提示 `Nothing to commit` 并中止

### 失败示例

```
Working tree is not clean, commit or stash changes first, aborted
Tag v0.2.0 already exists locally, aborted
Aborted by user, nothing was changed
git push tag failed, aborted
```

## 编码注意事项

`release.ps1` 内含中文提交信息，文件保存为 **UTF-8 带 BOM**；`bump-version.ps1` 输出全为英文，保存为 UTF-8 无 BOM。

PowerShell 5.1 会把无 BOM 的 UTF-8 当作 ANSI/GBK 解码。如果编辑后把 `release.ps1` 另存为无 BOM 的 UTF-8，中文提交信息会变成乱码（脚本仍能运行，但乱码会被写进 git 历史），请保持带 BOM。