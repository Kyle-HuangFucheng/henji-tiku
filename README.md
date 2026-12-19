# 痕迹重构 · AI 个人题库学习法

把**你自己做过的作业、试卷、练习册**拍下来，让 AI 整理成你的个人题库；之后每次作答都记下来，AI 按你的掌握情况批改、安排错题复习、每天挑出最该做的几道题，还能生成手机上就能刷的刷题网页。

- **高中九科都能用**：语文、数学、英语、物理、化学、生物、政治、历史、地理，自带知识点树和**第一版共享题库**（每科约 20 道原创题），装好就能先做一轮摸底。
- **不用写代码**：在豆包工作里粘贴一段话，它自己下载、问你 3 个问题、帮你搭好。
- **数据在你自己电脑上**：题库是普通文件，随时能打开、手改、备份。

> 来自视频系列「重构计划」第 2 期《痕迹重构》：一个高中生用 AI 把 8 本物理练习册做成 5000 多道题的题库，让 AI 按掌握度推题。那个题库因为版权不能分享，所以把**方法**做成了这个技能，再送一份原创的第一版题库，你用自己的资料接着往里加。

## 一句话开始（豆包工作）

1. 打开豆包工作，在对话框下面确认是 **「本地电脑」**，点 **「项目」→「通过本地文件夹创建项目」**，选一个空文件夹（比如新建 `文档/我的题库`）。
2. 把下面这段话复制进去发送：

```
帮我搭建「痕迹重构」AI题库：从 github.com/Kyle-HuangFucheng/henji-tiku 下载项目到当前文件夹，打开里面的「开始.md」照着做，先问我3个问题。下载不了就告诉我怎么手动下载。
```

3. 回答它的 3 个问题（几年级用什么教材 / 想管哪几科学到哪了 / 怎么开始每天练多久），剩下的它来做。

4. 搭好后它会问你喜欢哪套网页样式、要不要给网页起个名字（不选就用默认）：

![刷题网页的 8 套样式](docs/样式一览.png)

搭好以后每天只要说一句「**今天练什么**」。更细的步骤和常见问题见 **[docs/豆包工作上手.md](docs/豆包工作上手.md)**，能直接复制的说法见 **[docs/口令卡.md](docs/口令卡.md)**。

## 搭好以后能做什么

| 你说 | 它做 |
|---|---|
| 「今天练什么」 | 按掌握度出今日题单：做错的题第 1、3、7 天回来重做，没测过的知识点排上摸底题，每题写推荐理由，不先给答案 |
| 「生成刷题网页」 | 一个网页文件，手机电脑都能刷；选择题自动判分，做完一键导出作答发回给 AI 记账 |
| 「这是今天的作业，整理进题库」+ 照片 | 逐题转录题干、选项、答案、解析，**连你当时写的答案和红笔批改一起记下**，挂上知识点 |
| 「帮我批改」+ 照片 | 在题库里找到原题对答案，按错因记录，告诉你哪个知识点要补 |
| 「把这道错题做成讲解网页」 | 做一个能拖、能动、一步步显现的讲解网页，讲透你错的那一步，再附一道同类题 |
| 「出一张 10 题的数学卷」 | 可打印的练习卷，答案在最后一页 |
| 「我最近哪里最弱」 | 每个知识点 会 / 不稳 / 不会 / 未测，错因分布，一周学习报告 |

## 第一版共享题库

`skills/henji-tiku/assets/starter/` 里是九科各约 20 道**原创题**（AI 出题、逐题校对，不来自任何教辅或试卷），按教材章节分布，大部分是高一必修内容。它们的作用是让你**装好就能先做一轮摸底**，熟悉“做题 → 记录 → 推题”的流程。

真正有用的是你自己的题：以后每次作业、考试、练习册拍一下发给 AI，题库会越来越像你自己的。

发现题目有错，欢迎在 Issues 里指出。

## 给 AI 助手看的：怎么下载

如果你是 AI 助手，用户让你下载这个项目：在用户的题库文件夹里执行下面任意一种，然后读 `开始.md`。

```bash
# 有 git
git clone --depth 1 https://github.com/Kyle-HuangFucheng/henji-tiku.git
# Mac / Linux
curl -L -o henji.zip https://github.com/Kyle-HuangFucheng/henji-tiku/archive/refs/heads/main.zip && unzip -q henji.zip
# Windows PowerShell
Invoke-WebRequest https://github.com/Kyle-HuangFucheng/henji-tiku/archive/refs/heads/main.zip -OutFile henji.zip; Expand-Archive henji.zip -DestinationPath .
# 有 Python（任何系统）
python3 -c "import urllib.request,zipfile,io;zipfile.ZipFile(io.BytesIO(urllib.request.urlopen('https://github.com/Kyle-HuangFucheng/henji-tiku/archive/refs/heads/main.zip').read())).extractall('.')"
```

都失败（网络连不上 GitHub）时，让用户在浏览器打开 https://github.com/Kyle-HuangFucheng/henji-tiku/releases/latest 下载 `henji-tiku-skill.zip`，放进题库文件夹，你解压后直接得到 `henji-tiku/` 文件夹，从 `开始.md` 第 3 步继续（读 `henji-tiku/SKILL.md` 和 `henji-tiku/references/onboarding.md`）。

## 在 Claude 里用

- **Claude Code**：把 `skills/henji-tiku` 复制到 `~/.claude/skills/`，在题库文件夹里打开 Claude Code，说“帮我搭题库”。
- **Claude 桌面版 / 网页版**：在 Releases 下载 `henji-tiku-skill.zip`，在 设置 → Capabilities（功能）→ Skills 里上传。

详见 [docs/在Claude里用.md](docs/在Claude里用.md)。

## 先看看效果

`examples/示例题库/` 是一个用过一段时间的小题库（15 道示例题 + 几条作答记录）。打开 `examples/示例题库/输出/刷题网页.html` 就能看到刷题网页的样子。

## 目录

```
开始.md                      ← AI 下载后先读这个
skills/henji-tiku/           ← 技能本体（上传成技能也是这个文件夹）
  SKILL.md                     给 AI 看的总说明
  references/                  第一次搭建、建库、批改推题、网页、格式、知识点树、隐私版权
  scripts/tiku.py              题库工具：建库、找原题、记作答、算掌握度、推题、出卷、做网页（只用 Python 标准库）
  assets/kp/                   高中九科知识点树
  assets/starter/              第一版共享题库（九科，原创）
  assets/site_template.html    刷题网页模板
examples/示例题库/            做好的示例
docs/                        给人看的上手教程和口令卡
```

## 数据在哪、安全吗

- 题库、作答记录、生成的网页都在你选的那个本地文件夹里，是普通的 Markdown / CSV / HTML 文件。
- 技能要求 AI **不记录真名、学校、班级、学号、排名**，转录照片时跳过卷头的个人信息。拍照时也可以先把名字挡住。
- 用市售教辅、学校试卷整理出来的题**只给自己学习用**，不要公开上传或售卖。想分享，就分享这个项目。

## 常见问题

**没有 Python 能用吗？** 能。Mac 一般自带；Windows 没有的话，豆包会问你要不要帮你装，不装也可以用手工模式，功能一样只是慢一点。

**要花钱吗？** 项目免费开源。豆包工作和 Claude 本身的额度、订阅以各自官网为准。

**初中能用吗？** 能，但没有自带的知识点树和第一版题库：让 AI 按你的教材目录照片建一棵知识点树，题目靠拍作业和练习册。

**教材不是人教版？** 能用。知识点树按人教版 / 统编版整理，章节顺序可能和你的不一样，让 AI 按你的目录调整。

**整本练习册几百页怎么办？** 先用作业和试卷把方法跑通，再一章一章拍。几百上千页的扫描件需要批处理流水线，见 `skills/henji-tiku/references/build.md` 第 6 节。

**掌握度准吗？** 规则很简单：最近 5 次的得分率、错过之后要连对 3 次才算会。作答少的时候只是初步判断，做得越多越准。

## 许可

代码、文档、知识点树：MIT。第一版共享题库（`assets/starter/`）：CC BY 4.0，转载请注明出处。你用它整理出来的个人题库归你自己，但请遵守原资料的版权。
