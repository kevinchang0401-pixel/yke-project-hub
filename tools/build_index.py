#!/usr/bin/env python3
"""掃描 projects/*，產生：projects/index.json（案件清單）與 projects/<案號>/manifest.json（照片/文件索引/健檢）。
由 GitHub Actions 在每次上傳資料後自動執行；本機也可直接：python tools/build_index.py"""
import csv, json, re, sys, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROJ = ROOT / "projects"
CFG = ROOT / "config"
PRESETS = json.loads((CFG / "presets.json").read_text(encoding="utf-8"))
DOCS = json.loads((CFG / "doc-folders.json").read_text(encoding="utf-8"))
SHEETS = {  # 與 js/core.js 的 SHEETS 保持一致
    "progress": ("progress.csv", ["樓層", "區域", "狀態", "備註", "更新日期"]),
    "diary": ("diary.csv", ["日期", "天氣", "出工人數", "廠商", "施工內容", "明日預定", "問題", "填寫人"]),
    "rfi": ("rfi.csv", ["編號", "類型", "標題", "系統", "提出日期", "需回覆日期", "回覆日期", "狀態", "負責人", "備註"]),
    "issues": ("issues.csv", ["編號", "類別", "事項", "系統", "位置", "負責人", "期限", "狀態", "建立日期", "備註"]),
    "schedule": ("schedule.csv", ["日期", "結束日期", "項目", "類別", "廠商", "位置", "備註"]),
    "billing": ("billing.csv", ["項次", "項目", "對象", "權重%", "累計完成%", "本期完成%", "備註"]),
    "selfcheck": ("selfcheck.csv", ["日期", "檢查表", "位置", "系統", "結果", "檢查人", "缺失說明", "改善期限", "改善狀態"]),
    "links": ("links.csv", ["名稱", "分類", "網址", "備註"]),
}
LABEL = {"progress": "進度看板", "diary": "施工日誌", "rfi": "RFI／送審", "issues": "待辦／卡關", "schedule": "月曆排程", "billing": "計價", "selfcheck": "自主檢查", "links": "雲端連結"}
SCORED = ["progress", "diary", "rfi", "issues", "schedule", "billing", "selfcheck"]
IMG = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
SKIP = {"README.md", ".gitkeep", ".DS_Store", "Thumbs.db"}

try:
    from PIL import Image, ImageOps
except Exception:
    Image = None


def read_csv(p):
    with open(p, encoding="utf-8-sig", newline="") as f:
        r = list(csv.DictReader(f))
    return r


def num(v):
    try:
        return float(str(v).replace("%", "").replace(",", "").strip() or 0)
    except ValueError:
        return 0.0


def photos_of(pdir):
    out = []
    ph = pdir / "photos"
    if not ph.is_dir():
        return out
    th = ph / "thumbs"
    for f in sorted(ph.rglob("*")):
        if not f.is_file() or f.suffix.lower() not in IMG or "thumbs" in f.relative_to(ph).parts:
            continue
        rel = f.relative_to(ph).as_posix()
        parts = f.stem.split("_", 2)
        date = parts[0] if re.match(r"\d{4}-\d{2}-\d{2}$", parts[0]) else ""
        loc = parts[1] if len(parts) > 1 and date else ""
        desc = parts[2] if len(parts) > 2 and date else (f.stem if not date else "")
        item = {"path": rel, "name": f.name, "date": date, "location": loc, "desc": desc, "size": f.stat().st_size}
        if Image is not None and f.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}:
            t = th / (rel.replace("/", "__").rsplit(".", 1)[0] + ".jpg")
            try:
                if not t.exists() or t.stat().st_mtime < f.stat().st_mtime:
                    th.mkdir(exist_ok=True)
                    with Image.open(f) as im:
                        im = ImageOps.exif_transpose(im).convert("RGB")
                        im.thumbnail((480, 480))
                        im.save(t, "JPEG", quality=78)
                item["thumb"] = "thumbs/" + t.name
            except Exception as e:
                print("  thumb skip", f.name, e)
        out.append(item)
    return out


def docs_of(pdir):
    out = {}
    base = pdir / "docs"
    if not base.is_dir():
        return out
    for d in sorted(base.iterdir()):
        if not d.is_dir():
            continue
        files = []
        for f in sorted(d.rglob("*")):
            if f.is_file() and f.name not in SKIP:
                s = f.stat()
                files.append({"name": f.name, "path": f.relative_to(base).as_posix(), "size": s.st_size,
                              "modified": datetime.datetime.fromtimestamp(s.st_mtime, datetime.timezone.utc).replace(tzinfo=None).isoformat()})
        out[d.name] = files
    return out


def main():
    index, now = [], datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None).isoformat(timespec="seconds")
    for pdir in sorted(PROJ.iterdir()):
        if not pdir.is_dir() or pdir.name.startswith("_"):
            continue
        pj = pdir / "project.json"
        if not pj.exists():
            print("略過（無 project.json）:", pdir.name)
            continue
        p = json.loads(pj.read_text(encoding="utf-8"))
        preset = PRESETS.get(p.get("type"), {})
        p.setdefault("code", pdir.name)
        issues, csvinfo, ok_n = [], {}, 0
        if p["code"] != pdir.name:
            issues.append(f"project.json 的 code（{p['code']}）與資料夾名稱（{pdir.name}）不一致")
        for k in ("name", "levels", "zones"):
            if not p.get(k):
                issues.append(f"project.json 缺少「{k}」")
        data = {}
        for k, (fn, cols) in SHEETS.items():
            f = pdir / "data" / fn
            if not f.exists():
                csvinfo[k] = {"exists": False, "rows": 0}
                if k in SCORED:
                    issues.append(f"缺少 data/{fn}（{LABEL[k]}）")
                continue
            try:
                rows = read_csv(f)
            except Exception as e:
                csvinfo[k] = {"exists": True, "rows": 0, "error": str(e)}
                issues.append(f"data/{fn} 讀取失敗：{e}")
                continue
            head = list(rows[0].keys()) if rows else (f.read_text(encoding="utf-8-sig").splitlines() or [""])[0].split(",")
            miss = [c for c in cols if c not in [h.strip() for h in head]]
            csvinfo[k] = {"exists": True, "rows": len(rows), "missingCols": miss}
            data[k] = rows
            if miss:
                issues.append(f"data/{fn} 缺欄位：{'、'.join(miss)}")
            elif rows and k in SCORED:
                ok_n += 1
            elif k in SCORED:
                issues.append(f"data/{fn} 尚無資料列（{LABEL[k]}）")
        photos, docs = photos_of(pdir), docs_of(pdir)
        has_docs = any(docs.values())
        total = len(SCORED) + 2
        ok_n += (1 if photos else 0) + (1 if has_docs else 0)
        if not photos:
            issues.append("photos/ 尚無照片")
        if not has_docs:
            issues.append("docs/ 尚無文件")
        score = round(ok_n / total * 100)
        bill = data.get("billing", [])
        w = sum(num(r.get("權重%")) for r in bill)
        overall = round(sum(num(r.get("權重%")) * num(r.get("累計完成%")) for r in bill) / w, 1) if w else None
        closed = re.compile(r"已回覆|結案|已完成|核准|關閉|已解決|合格|已改善|完成")
        open_issues = sum(1 for r in data.get("issues", []) if not closed.search(r.get("狀態", "")))
        manifest = {"generatedAt": now, "csv": csvinfo, "photos": photos, "docs": docs, "docLabels": DOCS,
                    "health": {"score": score, "issues": issues}}
        (pdir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
        index.append({"code": p["code"], "name": p.get("name", ""), "client": p.get("client", ""), "type": p.get("type", ""),
                      "typeLabel": preset.get("label", p.get("type", "")), "icon": preset.get("icon", "🏗️"),
                      "status": p.get("status", ""), "public": bool(p.get("public", False)),
                      "publicModules": p.get("publicModules", ["board", "photos"]), "overall": overall,
                      "openIssues": open_issues, "photos": len(photos), "score": score})
        print(f"✔ {p['code']}  健檢 {score}%  照片 {len(photos)}  待補 {len(issues)} 項")
    (PROJ / "index.json").write_text(json.dumps({"generatedAt": now, "projects": index}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"共 {len(index)} 個案件 → projects/index.json")


if __name__ == "__main__":
    sys.exit(main())
