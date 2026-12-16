#!/usr/bin/env python3
"""建立新案件骨架。
用法：python tools/new_project.py Y2260001 "案名" --type datacenter --client "客戶" --pm "王經理" --floors B3:15 [--public]
類型：office_mep / cleanroom / datacenter / epc_all / civil / substation（見 config/presets.json）"""
import argparse, csv, json, shutil, sys, datetime
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import build_index as B

ap = argparse.ArgumentParser()
ap.add_argument("code"); ap.add_argument("name")
ap.add_argument("--type", default="epc_all", choices=[k for k in B.PRESETS if not k.startswith("_")])
ap.add_argument("--client", default=""); ap.add_argument("--pm", default="")
ap.add_argument("--floors", default="B1:10", help="地下:地上，例 B3:15 = B3~B1、1F~15F、RF")
ap.add_argument("--start", default=""); ap.add_argument("--end", default="")
ap.add_argument("--public", action="store_true", help="允許出現在外部看板網址")
a = ap.parse_args()

dest = B.PROJ / a.code
if dest.exists():
    sys.exit(f"已存在：{dest}")
shutil.copytree(B.PROJ / "_TEMPLATE", dest)
pre = B.PRESETS[a.type]; common = B.PRESETS["_common"]
bs, up = a.floors.upper().split(":")
levels = ["RF"] + [f"{i}F" for i in range(int(up), 0, -1)] + [f"B{i}" for i in range(1, int(bs.lstrip("B") or 0) + 1)]
proj = {"code": a.code, "name": a.name, "client": a.client, "type": a.type, "pm": a.pm, "status": "施工中",
        "startDate": a.start, "endDate": a.end, "public": a.public, "publicModules": ["board", "photos"],
        "levels": levels, "zones": pre["zones"], "systems": pre["systems"],
        "statusOptions": pre.get("statusOptions", common["statusOptions"]), "gasUrl": ""}
(dest / "project.json").write_text(json.dumps(proj, ensure_ascii=False, indent=2), encoding="utf-8")
with open(dest / "data" / "billing.csv", "w", encoding="utf-8-sig", newline="") as f:
    w = csv.writer(f); w.writerow(B.SHEETS["billing"][1])
    for i, (n, wt) in enumerate(pre["billing"], 1):
        w.writerow([i, n, "", wt, 0, 0, ""])
print(f"✔ 已建立 {dest}\n  1) 編輯 project.json（樓層/區域/起訖日）\n  2) 把資料放進 data/、photos/、docs/\n  3) python tools/build_index.py 或直接 push，Actions 會自動更新")
B.main()
