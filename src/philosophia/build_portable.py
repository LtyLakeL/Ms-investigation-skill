"""Bundle the no-dependencies route planner for opening as a single local file."""

from pathlib import Path
import re


folder = Path(__file__).resolve().parent
page = (folder / "index.html").read_text(encoding="utf-8")
style = (folder / "style.css").read_text(encoding="utf-8")
page = page.replace('  <link rel="stylesheet" href="style.css">', "  <style>\n" + style + "  </style>")
scripts = []


def bundle(match):
    source = (folder / match.group(1)).read_text(encoding="utf-8")
    scripts.append("<script>\n" + source + "</script>")
    return ""


page = re.sub(r'  <script src="([^\"]+)" defer></script>\n', bundle, page)
(folder / "open.html").write_text(page.replace("</body>", "\n".join(scripts) + "\n</body>"), encoding="utf-8")
