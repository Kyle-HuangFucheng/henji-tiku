# 在 Claude 里用

Skill 是开放格式，`skills/henji-tiku` 不用改就能在 Claude 里用。

## Claude Code（推荐，和原版最接近）

```bash
mkdir -p ~/.claude/skills
cp -r skills/henji-tiku ~/.claude/skills/
mkdir -p ~/Documents/我的题库 && cd ~/Documents/我的题库
claude
```

然后说「帮我建题库，我高二人教版，学物理和地理」。Claude Code 能直接运行 `tiku.py`、读写文件夹、看你拖进来的照片。

想让题库跟着项目走（比如放进一个 Git 仓库），也可以把技能放在项目里的 `.claude/skills/henji-tiku/`。

## Claude 桌面版 / 网页版

1. 在本仓库的 Releases 页面下载 `henji-tiku-skill.zip`（或自己把 `skills/henji-tiku` 文件夹压缩成 zip，zip 里第一层是 `henji-tiku/` 文件夹）。
2. 设置 → Capabilities（功能）→ Skills → 上传。需要打开代码执行。
3. 网页版的代码在云端沙箱里运行，读不到你电脑上的文件夹：每次会话把题库文件夹打包上传，结束时让它把更新后的文件打包给你下载。长期用建议 Claude Code 或桌面版连接本地文件夹。

## 和原版的区别

视频里的原版是一个更重的系统：Claude Code 子代理批量提取整本练习册、SQLite 数据库、MCP 连接器、本地网站开机自启。这个技能把它简化成「Markdown 题库 + CSV 记录 + 一个零依赖脚本」，换来的是：

- 任何能读写文件、能跑 Python 的 AI 都能用（豆包工作、Claude、其他支持 Skill 的工具）；
- 数据是纯文本，自己能看懂、能改、能备份；
- 规则（掌握度、复习间隔、推题顺序）和原版一致。

题量到几千道时脚本仍然够快；需要多设备同步、多人使用时，再考虑换数据库和网站。
