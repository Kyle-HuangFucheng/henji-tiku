#!/usr/bin/env python3
"""痕迹重构 · 个人题库工具（单文件，只用 Python 标准库，3.8+）。

题库是人能直接读写的 Markdown，作答记录是 CSV，AI 和人都能改。这个脚本只做需要算准的事：
查格式、找原题、记作答、算掌握度、排复习、推题、出练习卷和刷题网页。

    python3 tiku.py packs                                   # 自带哪些学科的知识点树和第一版题库
    python3 tiku.py init 我的题库 --subjects 数学,物理 --grade 高一   # 建题库文件夹（自动带第一版题库）
    python3 tiku.py check                                   # 检查题目格式
    python3 tiku.py find "一辆汽车以 10 m/s 的速度"          # 照片上读到的题干 → 找原题
    python3 tiku.py record WL-0003 错 --error 审题错误       # 记一次作答
    python3 tiku.py today                                   # 今日复习单（推题 + 到期复习）
    python3 tiku.py site                                    # 生成离线刷题网页
    python3 tiku.py platform                                # 痕迹重构平台（满血版网站，单文件）
    python3 tiku.py theme --preview                         # 8 套网页样式，点着切换；theme 3 --title "我的冲刺站" 换上

题库文件夹默认是当前目录或它的上级里第一个含 tiku.json 的目录；也可以用 --dir 或环境变量 TIKU_DIR 指定。
"""
import argparse
import csv
import difflib
import glob
import html
import io
import json
import os
import random
import re
import shutil
import sys
from collections import defaultdict
from datetime import date, datetime, timedelta

if hasattr(sys.stdout, "reconfigure"):
    for _s in (sys.stdout, sys.stderr):
        try:
            _s.reconfigure(encoding="utf-8")
        except Exception:
            pass

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(os.path.dirname(HERE), "assets")
RESULTS = ("对", "半对", "错")
SCORE = {"对": 1.0, "半对": 0.5, "错": 0.0}
REVIEW_DAYS = (1, 3, 7)
ERROR_TYPES = ["概念不清", "公式记错", "审题错误", "计算错误", "读图错误", "答题要点不全", "表述不规范",
               "记忆不牢", "不会做", "粗心", "其他"]
PREFIX = {"物理": "WL", "化学": "HX", "数学": "SX", "语文": "YW", "英语": "YY", "地理": "DL", "生物": "SW",
          "历史": "LS", "政治": "ZZ", "道德与法治": "DF", "科学": "KX"}
FIELDS = ["来源", "学科", "题型", "难度", "知识点", "题干", "选项", "答案", "解析", "痕迹", "图", "标签", "备注"]
ALIASES = {"出处": "来源", "题目": "题干", "参考答案": "答案", "正确答案": "答案", "答案解析": "解析",
           "作答": "痕迹", "作答情况": "痕迹", "我的作答": "痕迹", "Kyle作答情况": "痕迹", "插图": "图", "图片": "图",
           "考点": "知识点", "知识点标签": "知识点", "类型": "题型"}
LOG_HEAD = ["时间", "题号", "学科", "知识点", "结果", "错因", "备注", "方式"]
STATUS_ORDER = {"不会": 0, "不稳": 1, "未测": 2, "会": 3}


class Fail(Exception):
    pass


# ---------------------------------------------------------------- project
def find_root(given=None):
    d = given or os.environ.get("TIKU_DIR")
    if d:
        if not os.path.exists(os.path.join(d, "tiku.json")):
            raise Fail("{} 里没有 tiku.json。先运行：python3 tiku.py init {}".format(d, d))
        return os.path.abspath(d)
    cur = os.path.abspath(os.getcwd())
    while True:
        if os.path.exists(os.path.join(cur, "tiku.json")):
            return cur
        up = os.path.dirname(cur)
        if up == cur:
            raise Fail("没找到题库文件夹（含 tiku.json 的目录）。先运行：python3 tiku.py init 我的题库，"
                       "或者用 --dir 指定。")
        cur = up


class Project:
    def __init__(self, root):
        self.root = root
        self.cfg_path = os.path.join(root, "tiku.json")
        with open(self.cfg_path, encoding="utf-8") as f:
            self.cfg = json.load(f)
        self.log_path = os.path.join(root, "记录", "作答.csv")
        self._bank = None

    def p(self, *parts):
        return os.path.join(self.root, *parts)

    def save_cfg(self):
        with open(self.cfg_path, "w", encoding="utf-8") as f:
            json.dump(self.cfg, f, ensure_ascii=False, indent=2)

    # ---------- knowledge trees
    def trees(self):
        out = {}
        for path in sorted(glob.glob(self.p("知识点", "*.json"))):
            try:
                with open(path, encoding="utf-8") as f:
                    t = json.load(f)
            except ValueError as e:
                raise Fail("{} 不是合法 JSON：{}".format(os.path.relpath(path, self.root), e))
            subj = t.get("subject") or os.path.splitext(os.path.basename(path))[0]
            out[subj] = t
        return out

    # ---------- bank
    def bank(self):
        if self._bank is not None:
            return self._bank
        trees = self.trees()
        names, subj_of = {}, {}
        for subj, t in trees.items():
            for ch in t.get("tree", []):
                names[ch["id"]] = ch["name"]
                subj_of[ch["id"]] = subj
                for k in ch.get("children", []):
                    names[k["id"]] = k["name"]
                    subj_of[k["id"]] = subj
        Q, problems = {}, []
        for path in sorted(glob.glob(self.p("题库", "*.md"))):
            subj = os.path.splitext(os.path.basename(path))[0]
            for q in parse_md(path, subj):
                q["file"] = os.path.relpath(path, self.root)
                if q["id"] in Q:
                    problems.append("题号重复：{}（{} 第 {} 行，和 {}）".format(q["id"], q["file"], q["line"], Q[q["id"]]["file"]))
                    continue
                q["kp_ids"], q["kp_unknown"] = resolve_kp(q.get("知识点", ""), names, subj_of, q["subject"])
                q["_n"] = norm(q.get("题干", "") + "".join(q.get("options", {}).values()))
                Q[q["id"]] = q
        by_kp = defaultdict(list)
        for q in Q.values():
            for k in q["kp_ids"]:
                by_kp[k].append(q["id"])
        self._bank = dict(Q=Q, names=names, subj_of=subj_of, trees=trees, by_kp=by_kp, problems=problems)
        return self._bank

    def subjects(self):
        b = self.bank()
        s = set(b["trees"]) | {q["subject"] for q in b["Q"].values()} | set(self.cfg.get("学科", []))
        return sorted(s, key=lambda x: list(PREFIX).index(x) if x in PREFIX else 99)

    # ---------- attempts
    def log(self):
        if not os.path.exists(self.log_path):
            return []
        with open(self.log_path, encoding="utf-8-sig", newline="") as f:
            return [r for r in csv.DictReader(f) if r.get("时间")]

    def append_log(self, rows):
        new = not os.path.exists(self.log_path) or os.path.getsize(self.log_path) == 0
        os.makedirs(os.path.dirname(self.log_path), exist_ok=True)
        with open(self.log_path, "a", encoding="utf-8-sig" if new else "utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=LOG_HEAD)
            if new:
                w.writeheader()
            for r in rows:
                w.writerow({k: r.get(k, "") for k in LOG_HEAD})

    def history(self):
        h = defaultdict(list)
        for r in sorted(self.log(), key=lambda r: r["时间"]):
            for k in (r.get("知识点") or "").split():
                h[k].append((r["时间"], r["结果"], r.get("题号", "")))
        return h

    def learned(self, subj):
        """已学范围：tiku.json 里 "已学" 写了就用它（章编号会展开成整章）；没写就当题库里出现过的知识点都学过。"""
        b = self.bank()
        conf = (self.cfg.get("已学") or {}).get(subj)
        pts = {k for k, s in b["subj_of"].items() if s == subj and "." in k}
        if conf:
            out = set()
            for x in conf:
                out |= {x} if "." in x else {k for k in pts if k.split(".")[0] == x}
            return out & pts if pts else out, True
        used = {k for q in b["Q"].values() if q["subject"] == subj for k in q["kp_ids"]}
        return used, False


# ---------------------------------------------------------------- markdown parsing
HEAD_RE = re.compile(r"^##\s*\[([^\]]+)\]\s*(.*)$")
FIELD_RE = re.compile(r"^\s*[-*]\s*(?:\*\*)?([^\s：:*]{1,8})(?:\*\*)?\s*[：:]\s*(?:\*\*)?\s*(.*)$")
OPT_RE = re.compile(r"(?:^|\s|　|\n)(?:[-*]\s*)?\(?([A-H])\)?\s*[\.．、:：)]\s*")


def norm(s):
    return re.sub(r"[\W_]+", "", re.sub(r"\\[a-zA-Z]+", "", s or ""))


def parse_options(text):
    text = text.strip()
    if not text:
        return {}
    marks = list(OPT_RE.finditer("\n" + text))
    if len(marks) < 2:
        return {}
    src = "\n" + text
    out = {}
    for i, m in enumerate(marks):
        end = marks[i + 1].start() if i + 1 < len(marks) else len(src)
        out[m.group(1)] = src[m.end():end].strip().rstrip("；;")
    return out


def parse_md(path, default_subject):
    with open(path, encoding="utf-8-sig") as f:
        lines = f.read().splitlines()
    out, cur, field = [], None, None
    for n, line in enumerate(lines, 1):
        m = HEAD_RE.match(line)
        if m:
            cur = {"id": m.group(1).strip(), "title": m.group(2).strip(), "line": n, "subject": default_subject}
            out.append(cur)
            field = None
            continue
        if cur is None:
            continue
        if line.startswith("#"):          # 其他标题 = 这道题结束
            cur, field = None, None
            continue
        fm = FIELD_RE.match(line)
        if fm:
            name = ALIASES.get(fm.group(1), fm.group(1))
            if name in FIELDS:
                field = name
                val = fm.group(2).strip()
                # “题型：单选 ｜ 难度：3” 这类写在一行的
                parts = re.split(r"\s*[｜|]\s*(?=[^\s：:]{1,6}[：:])", val) if name in ("题型", "难度", "来源", "学科") else [val]
                cur[field] = (cur.get(field, "") + "\n" + parts[0]).strip() if field in cur else parts[0]
                for extra in parts[1:]:
                    k, _, v = re.split(r"([：:])", extra, maxsplit=1)
                    k = ALIASES.get(k.strip(), k.strip())
                    if k in FIELDS:
                        cur[k] = v.strip()
                continue
        if field:
            cur[field] = (cur.get(field, "") + "\n" + line.strip()).strip() if line.strip() else cur.get(field, "") + "\n"
    for q in out:
        for k in list(q):
            if isinstance(q[k], str):
                q[k] = q[k].strip()
        if q.get("学科"):
            q["subject"] = q["学科"]
        q["options"] = parse_options(q.get("选项", ""))
        d = re.search(r"\d+(\.\d+)?", q.get("难度", ""))
        q["difficulty"] = min(5.0, max(1.0, float(d.group()))) if d else 3.0
        q["review"] = "待复核" in (q.get("标签", "") + q.get("备注", "") + q.get("title", ""))
        q["ai_answer"] = "AI" in q.get("答案", "") and "解答" in q.get("答案", "")
        q["real_exam"] = "高考" in q.get("来源", "") and "真题" in (q.get("来源", "") + q.get("标签", ""))
        q["answer_letters"] = "".join(sorted(set(re.findall(r"[A-H]", re.sub(r"[（(].*?[)）]", "", q.get("答案", "")).split("\n")[0][:12]))))
        q["figures"] = [x.strip() for x in re.split(r"[\s,，；;]+", q.get("图", "")) if x.strip()]
    return out


def resolve_kp(text, names, subj_of, subj):
    """从“知识点”字段取编号；只写了名字的，按名字在本学科的树上找。"""
    ids, unknown = [], []
    if not text:
        return ids, unknown
    for raw in re.split(r"[,，；;、\n]+", text):
        raw = raw.strip().lstrip("#")
        if not raw:
            continue
        m = re.match(r"([A-Za-z]{1,3}\d+(?:\.\d+)?)", raw)
        if m:
            k = m.group(1).upper()
            (ids if k in names else unknown).append(k if k in names else raw)
            continue
        hit = [k for k, nm in names.items() if subj_of.get(k) == subj and "." in k and (raw == nm or (len(raw) >= 3 and raw in nm))]
        if len(hit) == 1:
            ids.append(hit[0])
        else:
            unknown.append(raw)
    seen = []
    for k in ids:
        if k not in seen:
            seen.append(k)
    return seen, unknown


# ---------------------------------------------------------------- mastery rules
def status_of(hist):
    """一个知识点的作答（从早到晚）→ 会 / 不稳 / 不会 / 未测。
    看最近 5 次（半对算 0.5）；从没错过且正确率 ≥ 0.8 → 会；错过以后要连对 3 次才算会；< 0.5 → 不会。"""
    if not hist:
        return "未测"
    last5 = [r for _, r, _ in hist[-5:]]
    acc = sum(SCORE.get(r, 0) for r in last5) / len(last5)
    if any(r != "对" for _, r, _ in hist):
        if len(hist) >= 3 and all(r == "对" for _, r, _ in hist[-3:]):
            return "会"
    elif acc >= 0.8:
        return "会"
    return "不会" if acc < 0.5 else "不稳"


def parse_time(t):
    try:
        return datetime.fromisoformat(t.strip().replace("T", " ")[:19])
    except ValueError:
        return datetime.fromisoformat(t.strip()[:10])


def due_review(hist, today=None):
    """错了以后第 1、3、7 天各复习一次；那天之后练过就算复习过。返回 (是否到期, 说明)。"""
    today = today or date.today()
    wrong = [(t, q) for t, r, q in hist if r == "错"]
    if not wrong:
        return False, ""
    w = parse_time(wrong[-1][0]).date()
    last = parse_time(hist[-1][0]).date()
    for k in reversed(REVIEW_DAYS):
        if w + timedelta(days=k) <= today and last < w + timedelta(days=k):
            return True, "{} 做错，第 {} 天复习".format(w.strftime("%m-%d"), k)
    return False, ""


# ---------------------------------------------------------------- helpers
def brief(q, n=60):
    s = re.sub(r"\s+", " ", q.get("题干", ""))
    return s if len(s) <= n else s[:n] + "…"


def kp_label(b, ids):
    return "、".join("{} {}".format(k, b["names"].get(k, "")) for k in ids) or "（无知识点）"


def write_out(prj, name, text):
    os.makedirs(prj.p("输出"), exist_ok=True)
    path = prj.p("输出", name)
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)
    return path


def q_markdown(q, b, with_answer=False, idx=None):
    head = "### {}{}".format("{}. ".format(idx) if idx else "", q["id"])
    meta = " · ".join(x for x in [q.get("题型"), q.get("来源")] if x)
    lines = [head, "*{}*  知识点：{}".format(meta, kp_label(b, q["kp_ids"])) if meta else "知识点：" + kp_label(b, q["kp_ids"]), "",
             q.get("题干", "")]
    for f in q.get("figures", []):
        lines.append("![图]({})".format(f))
    for k, v in q.get("options", {}).items():
        lines.append("- {}. {}".format(k, v))
    if with_answer:
        lines += ["", "**答案**：" + (q.get("答案") or "（缺）")]
        if q.get("解析"):
            lines.append("**解析**：" + q["解析"])
    return "\n".join(lines)


# ---------------------------------------------------------------- recommend
def mastery_rows(prj, subj):
    b, h = prj.bank(), prj.history()
    lr, _ = prj.learned(subj)
    rows = []
    for k, nm in b["names"].items():
        if "." not in k or b["subj_of"].get(k) != subj:
            continue
        hist = h.get(k, [])
        due, why = due_review(hist)
        rows.append(dict(kp=k, name=nm, learned=k in lr, status=status_of(hist), n=len(hist), due=due, why=why,
                         questions=len(b["by_kp"].get(k, []))))
    return rows


def recommend(prj, subj, n=10, mode="日常", chapter=""):
    b, h = prj.bank(), prj.history()
    lr, _ = prj.learned(subj)
    if not lr:
        raise Fail("{} 还没有可推的知识点：题库里的题都没挂知识点，或者没设已学范围。".format(subj))
    log = prj.log()
    done = {r["题号"] for r in log if r.get("题号")}
    last_res = {}
    for r in sorted(log, key=lambda r: r["时间"]):
        if r.get("题号"):
            last_res[r["题号"]] = r["结果"]
    rnd = random.Random(date.today().isoformat() + mode + subj)
    st = {k: status_of(h.get(k, [])) for k in lr}

    def ok(q, allow_done=False):
        return (q["subject"] == subj and q["kp_ids"] and all(k in lr for k in q["kp_ids"])
                and (allow_done or q["id"] not in done) and q.get("答案")
                and (not chapter or any(k.split(".")[0] == chapter for k in q["kp_ids"])))

    def pick(kps, target, per_kp, why):
        got = []
        for k in kps:
            pool = [b["Q"][i] for i in b["by_kp"].get(k, []) if ok(b["Q"][i])]
            rnd.shuffle(pool)
            pool.sort(key=lambda q: (abs(q["difficulty"] - target), q["review"], q["ai_answer"], not q["real_exam"]))
            got += [(q, why(k)) for q in pool[:per_kp]]
        return got

    def weak_why(k):
        hist = h.get(k, [])[-5:]
        right = sum(SCORE.get(r, 0) for _, r, _ in hist)
        return "{} {}「{}」：最近 {} 次得分 {:g}/{}".format(k, b["names"][k], st[k], len(hist), right, len(hist))

    out = []
    if mode == "诊断":
        out = pick([k for k in sorted(lr) if st[k] == "未测"], 3, 1, lambda k: "{} {} 还没测过，先摸底".format(k, b["names"][k]))
    elif mode == "提高":
        out = pick([k for k in lr if st[k] == "会"], 4.5, 2, lambda k: "{} {} 已经会了，上难度".format(k, b["names"][k]))
    else:
        due = [k for k in sorted(lr) if due_review(h.get(k, []))[0]]
        for k in due:      # 到期复习：优先重做当初做错的原题（这就是“痕迹”）
            why = due_review(h.get(k, []))[1]
            wrong_q = [qid for _, r, qid in h.get(k, []) if r == "错" and qid in b["Q"] and last_res.get(qid) == "错"]
            if wrong_q and ok(b["Q"][wrong_q[-1]], allow_done=True):
                out.append((b["Q"][wrong_q[-1]], "重做错题：{} {}，{}".format(k, b["names"][k], why)))
            else:
                out += pick([k], 2.5, 1, lambda k, why=why: "到期复习：{} {}，{}".format(k, b["names"][k], why))
        weak = sorted([k for k in lr if st[k] in ("不会", "不稳") and k not in due], key=lambda k: STATUS_ORDER[st[k]])
        for k in weak:     # 题少的时候没有新题可推，就把最近做错/半对的原题再推一次
            got = pick([k], 2.5, 2, weak_why)
            if not got:
                redo = [qid for _, r, qid in h.get(k, []) if r != "对" and qid in b["Q"] and last_res.get(qid) != "对"]
                if redo and ok(b["Q"][redo[-1]], allow_done=True):
                    got = [(b["Q"][redo[-1]], "再做一遍：" + weak_why(k))]
            out += got
        rest = [k for k in sorted(lr) if k not in due and k not in weak and st[k] != "会"]
        rnd.shuffle(rest)
        out += pick(rest, 3, 1, lambda k: "{} {} 还没测过".format(k, b["names"][k]))
        if len(out) < n:
            out += pick([k for k in lr if st[k] == "会"], 3.5, 1, lambda k: "{} {} 已会，保持手感".format(k, b["names"][k]))
    seen, final = set(), []
    for q, why in out:
        if q["id"] not in seen:
            seen.add(q["id"])
            if q["real_exam"]:
                why += "；高考真题"
            final.append((q, why))
    return final[:n], st


# ---------------------------------------------------------------- commands
def stage_of(grade):
    g = grade or ""
    if re.search(r"初|七年级|八年级|九年级", g):
        return "初中"
    if re.search(r"小学|[一二三四五六]年级", g):
        return "小学"
    return "高中"


def bundled(stage="高中"):
    """技能自带的知识点树和第一版题库：{学科: {"kp": 路径, "starter": 路径或 None, "n": 题数}}"""
    out = {}
    for path in sorted(glob.glob(os.path.join(ASSETS, "kp", stage + "*.json"))):
        name = os.path.splitext(os.path.basename(path))[0]
        subj = re.sub(r"^" + stage, "", name).split("-")[0]
        st = os.path.join(ASSETS, "starter", stage + subj + ".md")
        n = 0
        if os.path.exists(st):
            with open(st, encoding="utf-8") as f:
                n = sum(1 for ln in f if HEAD_RE.match(ln))
        out[subj] = {"kp": path, "name": name, "starter": st if n else None, "n": n}
    return out


def renumber(text, pre, start):
    """把第一版题库的题号（如 WL-0001）顺延到 start 开始，文中引用（“材料同 WL-0003”）一起改。"""
    olds = []
    for m in re.finditer(r"^##\s*\[(" + re.escape(pre) + r"-\d+)\]", text, re.M):
        if m.group(1) not in olds:
            olds.append(m.group(1))
    mp = {o: "{}-{:04d}".format(pre, start + i) for i, o in enumerate(olds)}
    if all(k == v for k, v in mp.items()):
        return text, len(olds)
    return re.sub(re.escape(pre) + r"-\d{4}\b", lambda m: mp.get(m.group(0), m.group(0)), text), len(olds)


def add_subject(root, cfg, s, starter=True):
    """给题库加一个学科：复制知识点树、第一版题库（题号接在已有题后面），返回说明文字。"""
    stage = stage_of(cfg.get("学生", {}).get("年级", ""))
    pack = bundled(stage).get(s)
    notes = []
    if s not in cfg.setdefault("学科", []):
        cfg["学科"].append(s)
    kp_dst = os.path.join(root, "知识点", s + ".json")
    if os.path.exists(kp_dst):
        notes.append("知识点树已存在，没动")
    elif pack:
        shutil.copy(pack["kp"], kp_dst)
        notes.append("知识点树 ← " + pack["name"])
        tb, ver = cfg.get("学生", {}).get("教材", ""), pack["name"].split("-", 1)[-1]

        def key(x):
            x = re.sub(r"[版AB\s]", "", x)
            return "人教" if re.search(r"人教|统编|部编", x) else x
        if tb and "新高考" not in ver and key(ver) not in key(tb):
            notes.append("注意：你的教材是「{}」，这棵树按「{}」整理，章节顺序可能不同，可以让 AI 按你的目录调整".format(tb, ver))
    else:
        notes.append("没有现成的{}{}知识点树，要按教材目录新建（见 references/kp.md）".format(stage, s))
    md = os.path.join(root, "题库", s + ".md")
    if not os.path.exists(md):
        with open(md, "w", encoding="utf-8") as f:
            f.write("# {}题库\n\n> 每道题以“## [题号]”开头，字段见技能里的 references/format.md。可以直接手改。\n".format(s))
    if starter and pack and pack["starter"]:
        with open(md, encoding="utf-8") as f:
            cur = f.read()
        if "痕迹重构第一版题库" in cur:
            notes.append("第一版题库已经导入过")
        else:
            pre = PREFIX.get(s) or "Q"
            nums = [int(x) for x in re.findall(r"^##\s*\[" + re.escape(pre) + r"-(\d+)\]", cur, re.M)]
            with open(pack["starter"], encoding="utf-8") as f:
                body = f.read()
            body = re.sub(r"\A#[^\n]*\n", "", body).strip()      # 去掉第一版题库自己的标题
            body, n = renumber(body, pre, max(nums) + 1 if nums else 1)
            with open(md, "a", encoding="utf-8") as f:
                f.write("\n\n" + body + "\n")
            notes.append("第一版题库 {} 题".format(n))
    elif starter and stage == "高中":
        notes.append("这一科还没有第一版题库，拍自己的作业和练习册来建")
    return "；".join(notes)


def cmd_init(a):
    root = os.path.abspath(a.folder)
    if os.path.exists(os.path.join(root, "tiku.json")):
        print("{} 已经是题库文件夹了，没有改动。要加学科用：add 学科名".format(root))
        return
    subjects = [s.strip() for s in re.split(r"[,，、\s]+", a.subjects or "") if s.strip()]
    for d in ("题库", "知识点", "图", "记录", "原始资料", "输出"):
        os.makedirs(os.path.join(root, d), exist_ok=True)
    cfg = {"学生": {"年级": a.grade or "", "教材": a.textbook or "", "目标": ""}, "学科": [], "已学": {},
           "说明": "已学：{学科: [章编号或知识点编号]}，不写就按题库里出现过的知识点推题。学生信息不要写真名、学校、学号。"}
    with open(os.path.join(root, "记录", "作答.csv"), "w", encoding="utf-8-sig", newline="") as f:
        csv.writer(f).writerow(LOG_HEAD)
    with open(os.path.join(root, "说明.md"), "w", encoding="utf-8") as f:
        f.write(README_PROJECT)
    if a.no_starter:
        cfg["导入第一版题库"] = False
    lines = [s + "：" + add_subject(root, cfg, s, not a.no_starter) for s in subjects]
    with open(os.path.join(root, "tiku.json"), "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)
    print("已建好题库文件夹：{}".format(root))
    print("\n".join(lines) or "还没选学科，之后用：add 学科名")


def cmd_add(a):
    prj = Project(find_root(a.dir))
    starter = prj.cfg.get("导入第一版题库", True) if a.starter is None else a.starter
    for s in [x.strip() for x in re.split(r"[,，、\s]+", a.subjects) if x.strip()]:
        print(s + "：" + add_subject(prj.root, prj.cfg, s, starter))
    prj.save_cfg()


def cmd_packs(a):
    stage = stage_of(a.grade or "")
    b = bundled(stage)
    if not b:
        print("{}没有自带的知识点树和题库：按教材目录新建知识点树（references/kp.md），题目靠拍作业、练习册来建。".format(stage))
        return
    print("{}自带：".format(stage))
    for s, v in sorted(b.items(), key=lambda x: list(PREFIX).index(x[0]) if x[0] in PREFIX else 99):
        with open(v["kp"], encoding="utf-8") as f:
            t = json.load(f)
        pts = sum(len(c.get("children", [])) for c in t.get("tree", []))
        print("- {}：知识点树 {}（{} 章 {} 点），第一版题库 {} 题".format(s, v["name"], len(t.get("tree", [])), pts, v["n"]))
    others = [s for s in ("语文", "数学", "英语", "物理", "化学", "生物", "政治", "历史", "地理") if s not in b]
    if others:
        print("没有自带的：{}（按教材目录新建知识点树）".format("、".join(others)))


README_PROJECT = """# 我的题库

这个文件夹是你的个人题库，由「痕迹重构」技能维护。所有东西都是普通文件，可以直接打开看、手动改。

在豆包工作里，回到建库的同一个项目，发一页作业并说「整理进题库，保留批改痕迹，告诉我题号并重新生成平台」。打开最新的 `输出/痕迹重构平台.html` 核对题目。想改功能也在这个项目里说，比如「首页加一个错题重练入口」。

关闭预览前点「交给豆包」，把内容粘回项目对话并发送，等豆包导入后核对记录。手写和照片要单独发。

| 位置 | 放什么 |
|---|---|
| 原始资料/ | 拍的试卷、作业、学案照片和 PDF（建库素材） |
| 题库/<学科>.md | 整理好的题目：题干、选项、答案、解析、你当时的作答痕迹 |
| 知识点/<学科>.json | 知识点树，题目靠它打标签、算掌握度 |
| 图/ | 题目里的插图 |
| 记录/作答.csv | 每次作答一行：对 / 半对 / 错、错因 |
| 输出/ | 今日复习单、练习卷、刷题网页、学习报告 |
| tiku.json | 年级、教材、学科、已学范围 |

隐私：照片里的姓名、学号、学校不要整理进题库；分享刷题网页前先确认里面没有个人信息。
版权：市售教辅、学校试卷整理出的题库只给自己用，不要公开上传。
"""


def cmd_check(a):
    prj = Project(find_root(a.dir))
    b = prj.bank()
    probs = list(b["problems"])
    if not b["trees"]:
        probs.append("知识点/ 里还没有知识点树：题目没法打标签，推题和掌握度都用不了。")
    for subj, t in b["trees"].items():
        ids = [ch.get("id") for ch in t.get("tree", [])] + [k.get("id") for ch in t.get("tree", []) for k in ch.get("children", [])]
        dup = sorted({i for i in ids if ids.count(i) > 1})
        if dup:
            probs.append("{} 知识点树编号重复：{}".format(subj, dup))
    fp = defaultdict(list)
    for q in b["Q"].values():
        where = "{} {}（{} 第 {} 行）".format(q["subject"], q["id"], q["file"], q["line"])
        if not q.get("题干"):
            probs.append(where + "：没有题干")
        if not q.get("答案"):
            probs.append(where + "：没有答案（不会被推荐；可以让 AI 解答并标“（AI解答）”）")
        if not q["kp_ids"]:
            probs.append(where + "：没有挂上知识点" + ("，这些对不上：{}".format(q["kp_unknown"]) if q["kp_unknown"] else ""))
        elif q["kp_unknown"]:
            probs.append(where + "：这些知识点对不上树：{}".format(q["kp_unknown"]))
        if "选" in q.get("题型", "") and len(q["options"]) < 2:
            probs.append(where + "：题型是选择题但没解析出选项（选项要写成 A. … B. …）")
        for f in q["figures"]:
            if not os.path.exists(prj.p(f)):
                probs.append(where + "：图片不存在 {}".format(f))
        if len(q["_n"]) >= 12:
            fp[q["_n"][:80]].append(q["id"])
    for ids in fp.values():
        if len(ids) > 1:
            probs.append("疑似重复题：{}".format("、".join(ids)))
    per = defaultdict(int)
    for q in b["Q"].values():
        per[q["subject"]] += 1
    print("题库：{} 题（{}）".format(len(b["Q"]), "，".join("{} {}".format(k, v) for k, v in per.items()) or "空"))
    print("知识点树：{}".format("，".join("{} {} 个点".format(s, sum(len(c.get("children", [])) for c in t.get("tree", []))) for s, t in b["trees"].items()) or "无"))
    print("待复核：{} 题；AI 解答的答案：{} 题".format(sum(q["review"] for q in b["Q"].values()), sum(q["ai_answer"] for q in b["Q"].values())))
    bad_log = [r for r in prj.log() if r.get("结果") not in RESULTS]
    if bad_log:
        probs.append("作答.csv 里有 {} 行结果不是 对/半对/错".format(len(bad_log)))
    if probs:
        print("\n发现 {} 个问题：".format(len(probs)))
        for x in probs[:200]:
            print("- " + x)
        if len(probs) > 200:
            print("- ……还有 {} 个".format(len(probs) - 200))
    else:
        print("\n格式检查全部通过。")


def cmd_next_id(a):
    prj = Project(find_root(a.dir))
    pre = PREFIX.get(a.subject) or "Q"
    nums = [int(m.group(1)) for q in prj.bank()["Q"] for m in [re.match(re.escape(pre) + r"-(\d+)$", q)] if m]
    start = max(nums) + 1 if nums else 1
    print("\n".join("{}-{:04d}".format(pre, start + i) for i in range(a.count)))


def cmd_kp(a):
    prj = Project(find_root(a.dir))
    b = prj.bank()
    subs = [a.subject] if a.subject else list(b["trees"])
    for s in subs:
        t = b["trees"].get(s)
        if not t:
            print("{}：没有知识点树".format(s))
            continue
        print("# {}知识点树（{}）".format(s, t.get("name", "")))
        for ch in t.get("tree", []):
            print("{} {}{}".format(ch["id"], ch["name"], "（{}）".format(ch["book"]) if ch.get("book") else ""))
            for k in ch.get("children", []):
                print("  {} {}".format(k["id"], k["name"]))


def cmd_find(a):
    prj = Project(find_root(a.dir))
    b = prj.bank()
    t = norm(a.text)
    if len(t) < 6:
        raise Fail("题干太短，多读几句再找")
    grams = {t[i:i + 3] for i in range(len(t) - 2)}
    pool = [q for q in b["Q"].values() if not a.subject or q["subject"] == a.subject]
    short = sorted(pool, key=lambda q: -sum(g in q["_n"] for g in grams))[:60]

    def cover(q):
        m = difflib.SequenceMatcher(None, t, q["_n"][:1500], autojunk=False)
        return sum(x.size for x in m.get_matching_blocks()) / len(t)
    scored = sorted(((cover(q), q) for q in short), key=lambda x: -x[0])[:a.n]
    if not scored or scored[0][0] < 0.5:
        print("题库里没找到（最高相似度 {:.2f}）。按库外题处理：自己解答，记录时用 record - 结果 --subject 学科 --kp 知识点。".format(scored[0][0] if scored else 0))
    for s, q in scored:
        print("相似度 {:.2f}  {}  [{}] {}".format(s, q["id"], kp_label(b, q["kp_ids"]), brief(q)))
    if scored and scored[0][0] >= 0.8:
        print("\n最可能是 {}。用 show {} --answer 看答案和解析再批改。".format(scored[0][1]["id"], scored[0][1]["id"]))


def cmd_show(a):
    prj = Project(find_root(a.dir))
    b = prj.bank()
    for qid in a.ids:
        q = b["Q"].get(qid)
        if not q:
            print("没有 {}".format(qid))
            continue
        print(q_markdown(q, b, with_answer=a.answer))
        if a.answer and q.get("痕迹"):
            print("**当时的痕迹**：" + q["痕迹"])
        hist = [r for r in prj.log() if r.get("题号") == qid]
        if hist:
            print("作答记录：" + "；".join("{} {}{}".format(r["时间"][:10], r["结果"], " " + r["错因"] if r.get("错因") else "") for r in hist))
        print()


def cmd_record(a):
    prj = Project(find_root(a.dir))
    b = prj.bank()
    if a.result not in RESULTS:
        raise Fail("结果只能是：对 / 半对 / 错")
    if a.error and a.error not in ERROR_TYPES:
        raise Fail("错因从这些里选：{}".format("、".join(ERROR_TYPES)))
    when = a.time or datetime.now().isoformat(sep=" ", timespec="seconds")
    try:
        parse_time(when)
    except ValueError:
        raise Fail("时间格式要像 2026-12-19 或 2026-12-19 20:30")
    if a.qid != "-":
        q = b["Q"].get(a.qid)
        if not q:
            raise Fail("题库里没有 {}。库外题用 “-” 当题号，再给 --subject 和 --kp。".format(a.qid))
        kps = a.kp or q["kp_ids"]
        subj = q["subject"]
    else:
        if not a.kp or not a.subject:
            raise Fail("库外题要给 --subject 学科 和 --kp 知识点编号")
        kps, subj = a.kp, a.subject
    bad = [k for k in kps if k not in b["names"]]
    if bad:
        raise Fail("这些知识点不在树上：{}（用 kp {} 查编号）".format(bad, subj))
    if not kps:
        raise Fail("{} 没挂知识点，先在题库里补上“知识点”字段".format(a.qid))
    prj.append_log([{"时间": when, "题号": "" if a.qid == "-" else a.qid, "学科": subj, "知识点": " ".join(kps), "结果": a.result,
                     "错因": a.error or "", "备注": a.note or "", "方式": a.via}])
    h = prj.history()
    print("已记录：{} {} {}{}".format(when[:16], a.qid, a.result, " / " + a.error if a.error else ""))
    for k in kps:
        print("  {} {} → {}".format(k, b["names"][k], status_of(h.get(k, []))))


def cmd_undo(a):
    prj = Project(find_root(a.dir))
    rows = prj.log()
    if not rows:
        raise Fail("还没有作答记录")
    last = rows[-1]
    os.remove(prj.log_path)
    prj.append_log(rows[:-1])
    print("已删除最后一条：{} {} {}".format(last["时间"], last.get("题号") or "库外题", last["结果"]))


def cmd_progress(a):
    prj = Project(find_root(a.dir))
    b = prj.bank()
    conf = prj.cfg.setdefault("已学", {})
    if a.action == "show" or not a.subject:
        for s in prj.subjects():
            lr, explicit = prj.learned(s)
            print("{}：{}（{} 个知识点）".format(s, "、".join(conf.get(s, [])) if explicit else "没设，按题库里出现过的知识点", len(lr)))
        return
    bad = [i for i in a.ids if i not in b["names"]]
    if bad:
        raise Fail("这些编号不在 {} 的知识点树上：{}".format(a.subject, bad))
    cur = set(conf.get(a.subject, []))
    if a.action == "upto":      # 学到第几章：树上从第一章到这一章全部算学过（树按教材顺序排）
        chs = [ch["id"] for ch in b["trees"].get(a.subject, {}).get("tree", [])]
        if len(a.ids) != 1 or a.ids[0] not in chs:
            raise Fail("upto 后面写一个章编号，如 progress 物理 upto K5（用 kp {} 查）".format(a.subject))
        a.ids, a.action = chs[:chs.index(a.ids[0]) + 1], "set"
    cur = set(a.ids) if a.action == "set" else cur | set(a.ids) if a.action == "add" else cur - set(a.ids)
    conf[a.subject] = sorted(cur, key=lambda x: [int(n) if n.isdigit() else n for n in re.findall(r"\d+|\D+", x)])
    prj.save_cfg()
    print("{} 已学：{}（{} 个知识点）".format(a.subject, "、".join(conf[a.subject]), len(prj.learned(a.subject)[0])))


def mastery_md(prj, subj):
    rows = [r for r in mastery_rows(prj, subj) if r["learned"]]
    if not rows:
        return "## {}\n还没有已学知识点。\n".format(subj)
    cnt = defaultdict(int)
    for r in rows:
        cnt[r["status"]] += 1
    lines = ["## {}".format(subj), "已学 {} 个知识点：会 {}，不稳 {}，不会 {}，未测 {}；今天该复习 {} 个。".format(
        len(rows), cnt["会"], cnt["不稳"], cnt["不会"], cnt["未测"], sum(r["due"] for r in rows)), ""]
    for st in ("不会", "不稳", "会"):
        pts = [r for r in rows if r["status"] == st]
        if pts:
            lines.append("- **{}（{}）**：{}".format(st, len(pts), "、".join("{} {}".format(r["kp"], r["name"]) for r in pts)))
    due = [r for r in rows if r["due"]]
    if due:
        lines.append("- **今天复习**：" + "、".join("{} {}（{}）".format(r["kp"], r["name"], r["why"]) for r in due))
    return "\n".join(lines) + "\n"


def cmd_mastery(a):
    prj = Project(find_root(a.dir))
    subs = [a.subject] if a.subject else prj.subjects()
    text = "# 掌握度（{}）\n\n".format(date.today()) + "\n".join(mastery_md(prj, s) for s in subs)
    print(text)
    print("已保存：" + write_out(prj, "掌握度.md", text))


def rec_text(prj, picks, subj, mode):
    b = prj.bank()
    lines = ["## {} · {}（{} 题）".format(subj, mode, len(picks))]
    for i, (q, why) in enumerate(picks, 1):
        lines += ["", q_markdown(q, b, idx=i), "", "> 推荐理由：" + why]
    return "\n".join(lines)


def short_note(got, want):
    if got >= want:
        return ""
    return "\n\n> 只推出 {} 题（要 {} 题）：已学范围里没做过的题用完了，做对过的题不会重推。再拍些作业、试卷或练习册加进题库，或者试试提高模式。".format(got, want)


def answer_text(prj, picks):
    b = prj.bank()
    return "\n\n".join(q_markdown(q, b, with_answer=True, idx=i) for i, (q, _) in enumerate(picks, 1))


def cmd_recommend(a):
    prj = Project(find_root(a.dir))
    subs = [a.subject] if a.subject else [s for s in prj.subjects() if any(q["subject"] == s for q in prj.bank()["Q"].values())]
    body, answers = [], []
    for s in subs:
        try:
            picks, _ = recommend(prj, s, a.n, a.mode, a.chapter or "")
        except Fail as e:
            body.append("## {}\n{}".format(s, e))
            continue
        if not picks:
            body.append("## {}\n没有可推的新题了：已学范围里的题都做过，或者都缺答案。".format(s))
            continue
        body.append(rec_text(prj, picks, s, a.mode) + short_note(len(picks), a.n))
        answers.append("## {}\n\n{}".format(s, answer_text(prj, picks)))
    text = "# 推荐练习（{}）\n\n> 先做完再看答案。做完把结果发给 AI，或在刷题网页里提交。\n\n".format(date.today()) + "\n\n".join(body)
    print(text)
    if a.save:
        print("\n已保存：{}；答案另存：{}".format(write_out(prj, "推荐练习.md", text),
                                           write_out(prj, "推荐练习_答案.md", "# 答案与解析\n\n" + "\n\n".join(answers))))


def cmd_today(a):
    prj = Project(find_root(a.dir))
    b = prj.bank()
    subs = [s for s in prj.subjects() if any(q["subject"] == s for q in b["Q"].values())]
    parts, answers = ["# 今日复习单 · {}\n".format(date.today().strftime("%Y-%m-%d"))], []
    total = 0
    for s in subs:
        try:
            picks, st = recommend(prj, s, a.n, "日常")
        except Fail as e:
            parts.append("## {}\n{}\n".format(s, e))
            continue
        due = [r for r in mastery_rows(prj, s) if r["due"] and r["learned"]]
        parts.append(mastery_md(prj, s))
        if picks:
            total += len(picks)
            parts.append(rec_text(prj, picks, s, "今日练习") + short_note(len(picks), a.n))
            answers.append("## {}\n\n{}".format(s, answer_text(prj, picks)))
        elif not due:
            parts.append("（{} 今天没有要做的题）".format(s))
        parts.append("")
    if not total:
        parts.append("今天没有推荐题。可以拍新的作业/试卷来扩充题库。")
    text = "\n".join(parts)
    print(text)
    print("\n已保存：{}；答案另存：{}".format(write_out(prj, "今日复习单.md", text),
                                       write_out(prj, "今日复习单_答案.md", "# 今日复习单 · 答案\n\n" + "\n\n".join(answers))))


def cmd_report(a):
    prj = Project(find_root(a.dir))
    b = prj.bank()
    since = datetime.now() - timedelta(days=a.days)
    rows = [r for r in prj.log() if parse_time(r["时间"]) >= since]
    res, errs, wrong_kp, by_subj = defaultdict(int), defaultdict(int), defaultdict(int), defaultdict(lambda: defaultdict(int))
    days = set()
    for r in rows:
        res[r["结果"]] += 1
        by_subj[r.get("学科", "")][r["结果"]] += 1
        days.add(r["时间"][:10])
        if r["结果"] != "对":
            errs[r.get("错因") or "未填"] += 1
            for k in (r.get("知识点") or "").split():
                wrong_kp[k] += 1
    lines = ["# 学习报告：最近 {} 天（{} 至 {}）".format(a.days, since.strftime("%m-%d"), date.today().strftime("%m-%d")), "",
             "共作答 {} 题，学习 {} 天：对 {}，半对 {}，错 {}。".format(len(rows), len(days), res["对"], res["半对"], res["错"]), ""]
    for s, d in by_subj.items():
        n = sum(d.values())
        lines.append("- {}：{} 题，正确率 {:.0%}".format(s or "未分科", n, (d["对"] + 0.5 * d["半对"]) / n if n else 0))
    if errs:
        lines += ["", "**错因分布**：" + "，".join("{} {}".format(k, v) for k, v in sorted(errs.items(), key=lambda x: -x[1]))]
    if wrong_kp:
        lines += ["", "**错得最多的知识点**："]
        for k, c in sorted(wrong_kp.items(), key=lambda x: -x[1])[:8]:
            lines.append("- {} {}：错 {} 次".format(k, b["names"].get(k, ""), c))
    lines += ["", "---", ""] + [mastery_md(prj, s) for s in prj.subjects()]
    text = "\n".join(lines)
    print(text)
    print("已保存：" + write_out(prj, "学习报告.md", text))


def cmd_import_log(a):
    """把刷题网页导出的作答（每行：作答|时间|题号|结果|错因|备注）记进 作答.csv，重复的跳过。"""
    prj = Project(find_root(a.dir))
    b = prj.bank()
    src = open(a.file, encoding="utf-8").read() if a.file and a.file != "-" else sys.stdin.read()
    have = {(r["时间"][:16], r.get("题号", "")) for r in prj.log()}
    rows, skipped, bad = [], 0, []
    extra = []
    for line in src.splitlines():
        line = line.strip()
        if line.startswith("进度|"):
            parts = (line.split("|") + ["", ""])[:3]
            subj, ids = parts[1].strip(), [x for x in re.split(r"[,，\s]+", parts[2]) if x]
            known = [k for k in ids if b["subj_of"].get(k) == subj]
            if subj:
                prj.cfg.setdefault("已学", {})[subj] = known
                extra.append("{} 已学范围改成 {} 个知识点".format(subj, len(known)))
            continue
        if line.startswith("外观|"):
            try:
                got = json.loads(line[3:])
            except ValueError:
                bad.append(line)
                continue
            look = prj.cfg.setdefault("平台外观", {})
            look.update({k: str(v)[:20000] for k, v in got.items() if k in PLATFORM_KEYS})
            extra.append("平台外观改了：" + "、".join(k for k in got if k in PLATFORM_KEYS))
            continue
        if not line.startswith("作答|"):
            continue
        parts = (line.split("|") + [""] * 6)[:6]
        _, t, qid, res, err, note = [x.strip() for x in parts]
        q = b["Q"].get(qid)
        if not q or res not in RESULTS:
            bad.append(line)
            continue
        t = t.replace("T", " ")[:19]
        if (t[:16], qid) in have:
            skipped += 1
            continue
        have.add((t[:16], qid))
        rows.append({"时间": t, "题号": qid, "学科": q["subject"], "知识点": " ".join(q["kp_ids"]), "结果": res,
                     "错因": err if err in ERROR_TYPES else "", "备注": note, "方式": "刷题网页"})
    prj.append_log(rows)
    if extra:
        prj.save_cfg()
    print("导入 {} 条，跳过重复 {} 条。".format(len(rows), skipped))
    for x in extra:
        print(x)
    if rows or extra:
        print("用了痕迹重构平台的话，再运行 platform 重新生成，平台上“待交给豆包”的记录会自动清掉。")
    for x in bad:
        print("没法导入（题号不存在或结果不对）：" + x)


def cmd_crop(a):
    """按比例坐标（0–1，左上角为原点）从原图裁出插图。模型估的坐标经常偏，裁完一定要打开看，不对就调整再裁。"""
    try:
        from PIL import Image
    except ImportError:
        raise Fail("没装 Pillow，裁不了图。可以让学生截图发来，或者先用整页图（见 references/build.md）。")
    prj = Project(find_root(a.dir))
    box = [float(x) for x in a.box]
    if not all(0 <= x <= 1 for x in box) or box[0] >= box[2] or box[1] >= box[3]:
        raise Fail("坐标要写成 左 上 右 下 四个 0–1 之间的比例，且 左<右、上<下")
    im = Image.open(a.image)
    w, h = im.size
    pad = a.pad
    x0, y0, x1, y1 = box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad
    im = im.crop((int(max(0, x0) * w), int(max(0, y0) * h), int(min(1, x1) * w), int(min(1, y1) * h))).convert("RGB")
    out = a.out if os.path.isabs(a.out) else prj.p(a.out)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    im.save(out, quality=90)
    print("已裁出：{}（{}×{}）。打开看一眼，图注、刻度、字母都在框里才算好。".format(os.path.relpath(out, prj.root), im.size[0], im.size[1]))


# ---------------------------------------------------------------- html outputs
def _img_src(prj, f, embed):
    path = prj.p(f)
    if embed and os.path.exists(path):
        import base64
        ext = os.path.splitext(f)[1].lower().lstrip(".") or "png"
        ext = "jpeg" if ext == "jpg" else ext
        with open(path, "rb") as fh:
            return "data:image/{};base64,{}".format(ext, base64.b64encode(fh.read()).decode())
    return "../" + f.replace(os.sep, "/")


def site_data(prj, embed, include_answers=True):
    b = prj.bank()
    subs = prj.subjects()
    rec_ids = {}
    for s in subs:
        try:
            picks, _ = recommend(prj, s, 10, "日常")
            rec_ids[s] = [[q["id"], why] for q, why in picks]
        except Fail:
            rec_ids[s] = []
    last = {}
    for r in sorted(prj.log(), key=lambda r: r["时间"]):
        if r.get("题号"):
            last[r["题号"]] = r["结果"]
    qs = []
    for q in b["Q"].values():
        qs.append({"id": q["id"], "s": q["subject"], "t": q.get("题型", ""), "src": q.get("来源", ""), "stem": q.get("题干", ""),
                   "opt": q["options"], "ans": q.get("答案", "") if include_answers else "", "al": q["answer_letters"],
                   "exp": q.get("解析", "") if include_answers else "", "kp": q["kp_ids"], "d": q["difficulty"],
                   "fig": [_img_src(prj, f, embed) for f in q["figures"]], "last": last.get(q["id"], ""),
                   "trace": q.get("痕迹", "")})
    mast = {s: [{"kp": r["kp"], "name": r["name"], "st": r["status"], "due": r["due"], "n": r["n"], "q": r["questions"]}
                for r in mastery_rows(prj, s) if r["learned"]] for s in subs}
    return {"date": date.today().isoformat(), "subjects": subs, "names": b["names"], "questions": qs, "rec": rec_ids,
            "mastery": mast, "errors": ERROR_TYPES, "title": prj.cfg.get("网页标题") or "我的题库"}


def themes():
    with open(os.path.join(ASSETS, "themes.json"), encoding="utf-8") as f:
        return json.load(f)["主题"]


def pick_theme(name):
    """按编号（"3"）、名字（"薄荷"）或 "3 薄荷" 找主题；找不到返回 None。"""
    ts = themes()
    name = str(name or "").strip()
    m = re.match(r"(\d+)", name)
    if m and 1 <= int(m.group(1)) <= len(ts):
        return int(m.group(1)), ts[int(m.group(1)) - 1]
    for i, t in enumerate(ts, 1):
        if name and (name in t["名"] or t["名"] in name):
            return i, t
    return None


def _scoped(css, scope):
    """把一段 CSS 的每个选择器前面加上 scope（预览页里给每个主题单独一套）。"""
    out = []
    for rule in css.split("}"):
        if "{" not in rule:
            continue
        sel, body = rule.split("{", 1)
        out.append(",".join(scope + " " + x.strip() for x in sel.split(",")) + "{" + body + "}")
    return "".join(out)


def theme_css(t, scope=":root"):
    v = ";".join("{}:{}".format(k, x) for k, x in t.get("vars", {}).items())
    css = "{}{{{}}}".format(scope, v) if v else ""
    extra = t.get("css", "")
    return css + (extra if scope == ":root" else _scoped(extra, scope)) if extra else css


PREVIEW_BAR = """<style>#tbar{position:fixed;left:0;right:0;bottom:0;z-index:20;background:var(--card);border-top:1px solid var(--line);
padding:8px 12px 10px;font-size:13px;color:var(--ink);box-shadow:0 -4px 16px rgba(0,0,0,.08)}#tbar .r{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
#tbar button{border:1px solid var(--line);background:var(--opt);color:var(--ink);border-radius:16px;padding:3px 11px;cursor:pointer;font-size:13px}
#tbar button.on{background:var(--accent);border-color:var(--accent);color:var(--on-ink)}#tbar p{margin:0 0 6px;text-align:center;color:var(--mute)}
body{padding-bottom:110px}</style>
<div id="tbar"><p>样式预览：点下面的数字切换。选好了告诉 AI「换成 3 号」，还可以顺便给网页起个名字。</p><div class="r" id="tbtns"></div></div>
<script>(function(){var T=__THEMES__,cur=__CUR__,b=document.getElementById("tbtns");
function set(i){document.documentElement.setAttribute("data-theme",i);[].forEach.call(b.children,function(x,j){x.className=j+1==i?"on":""});
document.querySelector("#tbar p").textContent=i+" 号 · "+T[i-1][0]+"："+T[i-1][1]+"。选好了告诉 AI「换成 "+i+" 号」。"}
T.forEach(function(t,j){var x=document.createElement("button");x.textContent=(j+1)+" "+t[0];x.onclick=function(){set(j+1)};b.appendChild(x)});set(cur)})()</script>
"""


def build_site(prj, embed, preview=False):
    with open(os.path.join(ASSETS, "site_template.html"), encoding="utf-8") as f:
        tpl = f.read()
    data = site_data(prj, embed)
    blob = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    out = tpl.replace("/*__DATA__*/null", blob).replace("/*__TITLE__*/", html.escape(data["title"]))
    got = pick_theme(prj.cfg.get("网页主题") or "1") or (1, themes()[0])
    if preview:
        style = "".join(theme_css(t, 'html[data-theme="{}"]'.format(i)) for i, t in enumerate(themes(), 1))
    else:
        style = theme_css(got[1])
    css = (prj.cfg.get("网页样式") or "").replace("</", "")
    style = (style + "\n" + css) if css else style    # “网页样式”的自定义 CSS 盖在主题上面（见 references/webpage.md）
    if style:
        out = out.replace("</head>", "<style>\n{}\n</style>\n</head>".format(style.replace("</", "")), 1)
    if preview:
        names = json.dumps([[t["名"], t["说"]] for t in themes()], ensure_ascii=False)
        out = out.replace("</body>", PREVIEW_BAR.replace("__THEMES__", names).replace("__CUR__", str(got[0])) + "</body>", 1)
    return out, data


def cmd_site(a):
    prj = Project(find_root(a.dir))
    out, data = build_site(prj, a.embed)
    name = a.out or "刷题网页.html"
    path = write_out(prj, name, out)
    print("已生成：{}（{} 题{}）".format(path, len(data["questions"]), "，图片已内嵌" if a.embed else ""))
    print("用浏览器打开就能刷题；做完点“导出作答”，把复制的文字发给 AI，或者运行 import-log 记进作答记录。")
    if not a.embed and any(q["fig"] for q in data["questions"]):
        print("提示：网页引用了 图/ 里的图片，发给别人或传到手机前用 --embed 把图片打包进网页。")


def cmd_theme(a):
    prj = Project(find_root(a.dir))
    ts = themes()
    if a.title and a.title.strip()[:30] != (prj.cfg.get("网页标题") or "我的题库"):
        print("提醒：改了网页名，旧网页里还没导出的作答不会带过来，先在旧网页点“导出作答”发给 AI。")
        prj.cfg["网页标题"] = a.title.strip()[:30]
    if a.name:
        got = pick_theme(a.name)
        if not got:
            raise Fail("没有这个样式：{}。可选：{}".format(a.name, "、".join("{} {}".format(i, t["名"]) for i, t in enumerate(ts, 1))))
        prj.cfg["网页主题"] = got[1]["名"]
    if a.name or a.title:
        prj.save_cfg()
        out, data = build_site(prj, False)
        path = write_out(prj, "刷题网页.html", out)
        print("已换好：样式「{}」，网页名「{}」。重新生成了 {}，刷新浏览器就能看到。".format(
            prj.cfg.get("网页主题") or ts[0]["名"], data["title"], path))
        return
    if a.preview:
        out, _ = build_site(prj, False, preview=True)
        path = write_out(prj, "样式预览.html", out)
        print("已生成：{}。用浏览器打开，点底部的数字切换样式，选好了告诉 AI 编号。".format(path))
        return
    cur = (pick_theme(prj.cfg.get("网页主题") or "1") or (1,))[0]
    for i, t in enumerate(ts, 1):
        print("{}{} {} —— {}".format("→ " if i == cur else "  ", i, t["名"], t["说"]))
    print("预览：theme --preview；换样式：theme 3；起名字：theme --title \"小林的冲刺站\"")



# ---------------------------------------------------------------- 痕迹重构平台（满血版网站前端，单文件）
PLATFORM_SITE = {"title": "痕迹重构", "student": "同学", "motto": "少做无用题，只做该做的题。", "accent": "#D97757", "custom_css": "",
                 "announcement": "关闭预览前，点 **交给豆包** 复制记录，回到建库的项目粘贴发送。打开豆包重新生成的文件，就能看到更新后的题库。"}
PLATFORM_KEYS = tuple(PLATFORM_SITE)


def _sig(x):
    import hashlib
    return hashlib.md5(json.dumps(x, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()[:10]


def _data_url(path):
    import base64
    ext = os.path.splitext(path)[1].lower().lstrip(".") or "png"
    with open(path, "rb") as fh:
        return "data:image/{};base64,{}".format("jpeg" if ext == "jpg" else ext, base64.b64encode(fh.read()).decode())


def platform_data(prj, embed):
    b = prj.bank()
    subs = prj.subjects()
    if not prj.cfg.get("平台编号"):
        import uuid
        prj.cfg["平台编号"] = uuid.uuid4().hex[:12]
        prj.save_cfg()
    kpname, kpch, chapters, book_of, learned = {}, {}, {}, {}, []
    subjects, types = [], []
    for subj in subs:
        tree = []
        for ch in b["trees"].get(subj, {}).get("tree", []):
            kps = [{"id": k["id"], "name": k["name"], "gk": k.get("gk", 0), "count": len(b["by_kp"].get(k["id"], [])), "card": False}
                   for k in ch.get("children", [])]
            tree.append({"id": ch["id"], "name": ch["name"], "book": ch.get("book", ""), "kps": kps})
            chapters[ch["id"]] = [k["id"] for k in kps]
            book = (ch.get("book") or "").split(" ")[0]
            for k in kps:
                kpname[k["id"]], kpch[k["id"]], book_of[k["id"]] = k["name"], ch["id"], book
        pts, _ = prj.learned(subj)
        learned += sorted(pts, key=lambda k: list(kpname).index(k) if k in kpname else 1e9)
        subjects.append({"id": subj, "tree": tree, "count": 0, "books": [], "origins": [], "materials": []})
    sj = {x["id"]: x for x in subjects}
    qs, by_first = [], defaultdict(list)
    for q in b["Q"].values():
        if q["subject"] not in sj:
            continue
        src = q.get("来源", "")
        kind = "第一版题库" if "第一版题库" in src else "AI 出题" if src.startswith("AI") else "我的题"
        book = book_of.get(q["kp_ids"][0], "") if q["kp_ids"] else ""
        t = q.get("题型", "") or "其他"
        if t not in types:
            types.append(t)
        x = sj[q["subject"]]
        x["count"] += 1
        if kind not in x["materials"]:
            x["materials"].append(kind)
        if book and book not in [bk["id"] for bk in x["books"]]:
            x["books"].append({"id": book, "name": book, "count": 0})
        for bk in x["books"]:
            if bk["id"] == book:
                bk["count"] += 1
        qs.append({"id": q["id"], "subject": q["subject"], "type": t, "difficulty": q["difficulty"], "stem": q.get("题干", ""),
                   "options": q["options"], "figures": [_img_src(prj, f, embed) for f in q["figures"]],
                   "kp": [{"id": k, "name": b["names"].get(k, k)} for k in q["kp_ids"]], "origin": None, "origin_kind": kind,
                   "guangdong": False, "book": book, "book_name": book or "未分册", "material": kind, "block": src, "group": None,
                   "no": None, "page": None, "uncertain": ["待复核"] if q["review"] else [], "custom": False, "edited": False,
                   "context": None, "points": None, "tags": [x for x in re.split(r"[\s#,，]+", q.get("标签", "")) if x],
                   "has_expl_fig": False, "ctx": None, "answer": q.get("答案", ""), "explanation": q.get("解析", ""),
                   "explanation_figures": [], "traps": [], "methods": [], "value_note": q.get("备注") or None,
                   "source_book": book or q["subject"], "my_answer": q.get("痕迹") or None, "fp": q["id"], "sim": [], "dup": []})
        if q["kp_ids"]:
            by_first[q["kp_ids"][0]].append(q["id"])
    for d in qs:
        if d["kp"]:
            d["sim"] = [i for i in by_first[d["kp"][0]["id"]] if i != d["id"]][:6]
    for x in subjects:
        x["origins"] = list(x["materials"])
    attempts = []
    for r in sorted(prj.log(), key=lambda r: r["时间"]):
        kps = (r.get("知识点") or "").split()
        if r.get("结果") not in RESULTS or not kps:
            continue
        t = r["时间"].strip().replace(" ", "T")
        t = (t + "T00:00:00")[:19] if len(t) == 10 else t[:19]
        attempts.append({"time": t, "qid": r.get("题号") or None, "subject": r.get("学科") or None, "kp": kps, "result": r["结果"],
                         "error_type": r.get("错因") or None, "note": r.get("备注") or None, "source": None, "minutes": None,
                         "via": r.get("方式") or "题库", "ext_key": None})
    site = dict(PLATFORM_SITE)
    site.update({k: str(v) for k, v in (prj.cfg.get("平台外观") or {}).items() if k in PLATFORM_KEYS})
    return {"key": prj.cfg["平台编号"], "version": date.today().isoformat(), "site": site, "subjects": subjects,
            "types": types or ["单选"], "errors": ERROR_TYPES, "kpname": kpname, "kpch": kpch, "chapters": chapters,
            "learned": learned, "questions": qs, "attempts": attempts, "cards": {},
            "sig": {"learned": _sig(sorted(learned)), "site": _sig(site)}}


ACCENTS = {"橙": "#D97757", "红": "#C6613F", "绿": "#6F8A55", "蓝": "#5E8CB8", "紫": "#8A6A9E", "黄": "#C9962E", "黑": "#1F1E1D",
           "粉": "#D9738F", "青": "#3E9C9A"}


def cmd_platform(a):
    prj = Project(find_root(a.dir))
    look = prj.cfg.get("平台外观") or {}
    changed = []
    for k, v in (("title", a.title), ("student", a.student), ("motto", a.motto), ("announcement", a.announcement)):
        if v is not None:
            look[k] = v.strip()[:200]
            changed.append(k)
    if a.accent:
        c = ACCENTS.get(a.accent.strip().rstrip("色"), a.accent.strip())
        if not re.match(r"^#[0-9a-fA-F]{6}$", c):
            raise Fail("主题色写颜色名（{}）或 #5E8CB8 这样的色号".format("、".join(ACCENTS)))
        look["accent"] = c
        changed.append("accent")
    if changed:
        prj.cfg["平台外观"] = look
        prj.save_cfg()
    pdir = os.path.join(ASSETS, "platform")
    rd = lambda n: open(os.path.join(pdir, n), encoding="utf-8").read()
    data = platform_data(prj, a.embed)
    js = lambda t: re.sub(r"</(script)", r"<\\/\1", t, flags=re.I)
    blob = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    css = rd("app.css").replace("/*__LOGO__*/", _data_url(os.path.join(pdir, "logo.png")))
    out = rd("index.html")
    for k, v in (("/*__FAVICON__*/", _data_url(os.path.join(pdir, "favicon.png"))), ("/*__CSS__*/", css),
                 ("/*__DATA__*/", "window.HENJI=" + blob + ";"), ("/*__API__*/", js(rd("henji-api.js"))),
                 ("/*__APP__*/", js(rd("app.js"))), ("/*__QUIZ__*/", js(rd("quiz.js")))):
        assert k in out, k
        out = out.replace(k, v)
    out = out.replace("<title>痕迹重构</title>", "<title>{}</title>".format(html.escape(data["site"]["title"])), 1)
    name = a.out or "痕迹重构平台.html"
    path = write_out(prj, name, out)
    n = len(data["questions"])
    print("已生成：{}（{} 科 {} 题，{} 条作答记录{}）".format(path, len(data["subjects"]), n, len(data["attempts"]),
                                                       "，图片已内嵌" if a.embed else ""))
    print("这是满血版痕迹重构平台：今日推题、题库筛选、知识图谱、练习篮出卷、在线答题、学习记录。用浏览器打开（豆包云电脑里会在右侧预览）。")
    print("作答不会自动回到项目。关闭预览前点「交给豆包」复制记录，粘回同一项目发送。用 import-log 导入，再重新生成平台（云电脑用 platform --embed）。")
    if not a.embed and any(q["figures"] for q in data["questions"]):
        print("提示：有题图。要发到手机或别的设备，用 --embed 把图片打包进去。")


def cmd_paper(a):
    prj = Project(find_root(a.dir))
    b = prj.bank()
    if a.ids:
        picks = [(b["Q"][i], "") for i in a.ids if i in b["Q"]]
        miss = [i for i in a.ids if i not in b["Q"]]
        if miss:
            print("这些题号不存在，已跳过：" + "、".join(miss))
    else:
        if not a.subject:
            raise Fail("给题号，或者用 --subject 按推荐出卷")
        picks, _ = recommend(prj, a.subject, a.n, a.mode)
    if not picks:
        raise Fail("没有可出的题")
    title = a.title or "练习卷 · {}".format(date.today().strftime("%m月%d日"))

    def esc(s):
        return html.escape(s or "").replace("\n", "<br>")
    items, keys = [], []
    for i, (q, _) in enumerate(picks, 1):
        figs = "".join('<img src="{}">'.format(_img_src(prj, f, True)) for f in q["figures"])
        opts = "".join("<div class='o'>{}. {}</div>".format(k, esc(v)) for k, v in q["options"].items())
        space = "" if q["options"] else "<div class='space'></div>"
        items.append("<div class='q'><b>{}.</b> <span class='src'>{}</span> {}{}<div class='opts'>{}</div>{}</div>".format(
            i, esc(q.get("来源", "")), esc(q.get("题干")), figs, opts, space))
        keys.append("<div class='a'><b>{}. {}</b>　答案：{}<br>{}</div>".format(i, q["id"], esc(q.get("答案")), esc(q.get("解析"))))
    doc = PAPER_HTML.format(title=html.escape(title), items="".join(items), keys="".join(keys))
    name = "{}.html".format(re.sub(r"[\\/:*?\"<>| ·]+", "_", title))
    print("已生成：{}（{} 题，最后一页是答案）。用浏览器打开 → 打印 → 存为 PDF。".format(write_out(prj, name, doc), len(picks)))


PAPER_HTML = """<!DOCTYPE html><html lang="zh"><head><meta charset="utf-8"><title>{title}</title>
<script>window.MathJax={{tex:{{inlineMath:[['$','$']]}}}}</script>
<script async src="https://cdn.bootcdn.net/ajax/libs/mathjax/3.2.2/es5/tex-mml-chtml.js" onerror="var s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-mml-chtml.js';document.head.appendChild(s)"></script>
<style>body{{font:15px/1.7 "Songti SC","SimSun",serif;max-width:760px;margin:24px auto;padding:0 20px;color:#222}}
h1{{text-align:center;font-size:22px}}.info{{text-align:center;color:#666;margin-bottom:18px}}.q{{margin:16px 0;break-inside:avoid}}
.src{{color:#888;font-size:12px}}.opts{{display:grid;grid-template-columns:1fr 1fr;gap:2px 24px;margin-top:4px}}
.space{{height:110px}}img{{max-width:60%;display:block;margin:6px 0}}.keys{{break-before:page}}.a{{margin:10px 0;font-size:14px}}
@media print{{body{{margin:0}}}}</style></head><body><h1>{title}</h1><div class="info">姓名________　用时________　得分________</div>
{items}<div class="keys"><h1>答案与解析</h1>{keys}</div></body></html>"""


# ---------------------------------------------------------------- main
def main(argv=None):
    ap = argparse.ArgumentParser(prog="tiku.py", description="痕迹重构 · 个人题库工具")
    ap.add_argument("--dir", help="题库文件夹（默认自动找含 tiku.json 的目录）")
    sp = ap.add_subparsers(dest="cmd")

    s = sp.add_parser("init", help="新建题库文件夹")
    s.add_argument("folder")
    s.add_argument("--subjects", default="", help="学科，逗号分隔，如 物理,地理")
    s.add_argument("--grade", default="", help="年级，如 高二")
    s.add_argument("--textbook", default="", help="教材版本，如 人教版")
    s.add_argument("--no-starter", action="store_true", help="不导入第一版题库")
    s.set_defaults(fn=cmd_init)

    s = sp.add_parser("add", help="给题库加学科（复制知识点树和第一版题库）")
    s.add_argument("subjects", help="学科，逗号分隔")
    mode = s.add_mutually_exclusive_group()
    mode.add_argument("--no-starter", dest="starter", action="store_false", help="这次只加知识点树")
    mode.add_argument("--starter", dest="starter", action="store_true", help="这次也导入第一版题库")
    s.set_defaults(fn=cmd_add, starter=None)

    s = sp.add_parser("packs", help="看技能自带哪些学科的知识点树和第一版题库")
    s.add_argument("--grade", default="", help="年级，如 高一、初二")
    s.set_defaults(fn=cmd_packs)

    sp.add_parser("check", help="检查题库格式、缺答案、知识点对不上、重复题").set_defaults(fn=cmd_check)

    s = sp.add_parser("next-id", help="给新题分配题号")
    s.add_argument("subject")
    s.add_argument("-n", "--count", type=int, default=1)
    s.set_defaults(fn=cmd_next_id)

    s = sp.add_parser("kp", help="列出知识点树（打标签时查编号）")
    s.add_argument("subject", nargs="?")
    s.set_defaults(fn=cmd_kp)

    s = sp.add_parser("find", help="用照片上读到的题干找原题")
    s.add_argument("text")
    s.add_argument("--subject")
    s.add_argument("-n", type=int, default=3)
    s.set_defaults(fn=cmd_find)

    s = sp.add_parser("show", help="看题（--answer 带答案）")
    s.add_argument("ids", nargs="+")
    s.add_argument("--answer", action="store_true")
    s.set_defaults(fn=cmd_show)

    s = sp.add_parser("record", help="记一次作答")
    s.add_argument("qid", help="题号；库外题写 -")
    s.add_argument("result", help="对 / 半对 / 错")
    s.add_argument("--error", help="错因：" + "、".join(ERROR_TYPES))
    s.add_argument("--note", help="备注：错在哪一步、写了什么")
    s.add_argument("--kp", nargs="*", help="知识点编号（库外题必填）")
    s.add_argument("--subject", help="学科（库外题必填）")
    s.add_argument("--time", help="作答时间，默认现在；补记旧试卷时写试卷日期")
    s.add_argument("--via", default="批改", help="方式：批改 / 痕迹 / 自测 / 刷题网页")
    s.set_defaults(fn=cmd_record)

    sp.add_parser("undo", help="删掉最后一条作答记录").set_defaults(fn=cmd_undo)

    s = sp.add_parser("progress", help="已学范围：progress 物理 upto K5（学到第5章）/ add K1 K2 / set / remove / show")
    s.add_argument("subject", nargs="?")
    s.add_argument("action", nargs="?", default="show", choices=["add", "set", "remove", "show", "upto"])
    s.add_argument("ids", nargs="*")
    s.set_defaults(fn=cmd_progress)

    s = sp.add_parser("mastery", help="掌握度")
    s.add_argument("--subject")
    s.set_defaults(fn=cmd_mastery)

    s = sp.add_parser("recommend", help="推题（不带答案）")
    s.add_argument("--subject")
    s.add_argument("-n", type=int, default=10)
    s.add_argument("--mode", default="日常", choices=["诊断", "日常", "提高"])
    s.add_argument("--chapter", help="只推某一章，如 K11")
    s.add_argument("--save", action="store_true", help="存到 输出/推荐练习.md，答案另存")
    s.set_defaults(fn=cmd_recommend)

    s = sp.add_parser("today", help="今日复习单（每科推题 + 到期复习），存到 输出/")
    s.add_argument("-n", type=int, default=5, help="每科几题")
    s.set_defaults(fn=cmd_today)

    s = sp.add_parser("report", help="学习报告")
    s.add_argument("--days", type=int, default=7)
    s.set_defaults(fn=cmd_report)

    s = sp.add_parser("site", help="生成离线刷题网页")
    s.add_argument("--embed", action="store_true", help="把图片打包进网页（发给别人、传手机用）")
    s.add_argument("--out", help="文件名，默认 刷题网页.html")
    s.set_defaults(fn=cmd_site)

    s = sp.add_parser("theme", help="刷题网页的样式：theme 列出 / theme --preview 预览 / theme 3 换样式 / --title 起名字")
    s.add_argument("name", nargs="?", help="样式编号或名字")
    s.add_argument("--title", help="网页名字，比如 小林的物理冲刺站")
    s.add_argument("--preview", action="store_true", help="生成 输出/样式预览.html，在网页里点着切换")
    s.set_defaults(fn=cmd_theme)

    s = sp.add_parser("platform", help="生成痕迹重构平台（满血版网站：今日推题、题库、知识图谱、练习篮、在线答题）")
    s.add_argument("--embed", action="store_true", help="把题图打包进网页（发到手机、别的设备用）")
    s.add_argument("--out", help="文件名，默认 痕迹重构平台.html")
    s.add_argument("--title", help="平台名字，比如 小林的冲刺站")
    s.add_argument("--student", help="首页怎么称呼学生（昵称，别写真名）")
    s.add_argument("--accent", help="主题色：橙/红/绿/蓝/紫/黄/黑/粉/青，或 #5E8CB8")
    s.add_argument("--motto", help="首页口号")
    s.add_argument("--announcement", help="首页公告（支持 Markdown，空字符串不显示）")
    s.set_defaults(fn=cmd_platform)

    s = sp.add_parser("paper", help="出可打印的练习卷（答案在最后一页）")
    s.add_argument("ids", nargs="*")
    s.add_argument("--subject")
    s.add_argument("-n", type=int, default=10)
    s.add_argument("--mode", default="日常", choices=["诊断", "日常", "提高"])
    s.add_argument("--title")
    s.set_defaults(fn=cmd_paper)

    s = sp.add_parser("crop", help="从原图按比例坐标裁插图（需要 Pillow）")
    s.add_argument("image", help="原图路径")
    s.add_argument("box", nargs=4, help="左 上 右 下，0–1 的比例")
    s.add_argument("--out", required=True, help="保存到，如 图/WL-0001.jpg")
    s.add_argument("--pad", type=float, default=0.01, help="四周多留的比例，默认 0.01")
    s.set_defaults(fn=cmd_crop)

    s = sp.add_parser("import-log", help="导入刷题网页导出的作答")
    s.add_argument("file", nargs="?", help="文本文件；不给就从标准输入读")
    s.set_defaults(fn=cmd_import_log)

    a = ap.parse_args(argv)
    if not getattr(a, "fn", None):
        ap.print_help()
        return 0
    try:
        a.fn(a)
    except Fail as e:
        print("出错：{}".format(e), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
