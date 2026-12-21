"""Run the preview workflow's shell with a fake GitHub API and real jq."""
import json
import os
from pathlib import Path
import subprocess
from textwrap import dedent

root = Path(__file__).resolve().parents[1]
workflow = (root / ".github/workflows/ci-release.yml").read_text()
job = workflow.split("\n  preview-link:\n", 1)[1].split("\n  sync-vendor:", 1)[0]
script = dedent(job.split("        run: |\n", 1)[1])
fake_api = r'''
gh() {
  case "$*" in
    "api repos/test/repo/pulls/19 --jq "*) echo "$CURRENT" ;;
    "api --paginate repos/test/repo/issues/19/comments") printf '%s\n' "$PAGES" ;;
    "api --silent -X "*) printf '%s\n' "$4 $5" "$7" ;;
    *) echo "Unexpected API call $*" >&2; return 1 ;;
  esac
}
'''
old = 'a' * 40
head = 'b' * 40


def run(sha, pages, current=head, link="artifact.zip"):
    result = subprocess.run(
        ["bash", "-c", fake_api + script],
        env={"PATH": os.environ["PATH"], "GITHUB_REPOSITORY": "test/repo",
             "PR": "19", "HEAD_SHA": sha, "CURRENT": current, "URL": link,
             "SCREENS": "screens.zip", "PAGES": "\n".join(map(json.dumps, pages))},
        text=True, capture_output=True, check=True)
    return result.stdout


def comment(number, revision, author="github-actions[bot]"):
    return {"id": number, "user": {"login": author},
            "body": f"<!-- pdf-compare-preview:{revision} -->\nold link"}


if __name__ == "__main__":
    first = run(old, [[]], current=old)
    assert first.startswith("POST repos/test/repo/issues/19/comments\n")
    pages = [[comment(10, old), comment(11, head, "someone")]]
    new = run(head, pages)
    assert new.startswith("POST repos/test/repo/issues/19/comments\n")
    assert f"<!-- pdf-compare-preview:{head} -->" in new and head[:7] in new
    assert "(artifact.zip)" in new and "(screens.zip)" in new
    pages.append([comment(12, head)])
    retry = run(head, pages, link="retry.zip")
    assert retry.startswith("PATCH repos/test/repo/issues/comments/12\n")
    assert "(retry.zip)" in retry
    assert not run(old, pages), "An obsolete run must not post"
    assert not run(head, pages, current=""), "A closed PR must not get a comment"
    print("PR preview links verified across commits, reruns and stale runs.")
