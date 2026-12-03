"""FR-51: Verify the app restores the most recent diagram from localStorage on
reload and informs the user that it was restored.

Flow (all inside a containerized browser):
  1. Fresh load -> empty canvas, no restore notice.
  2. Inject a diagram into localStorage (as the useDiagram hook would persist).
  3. Reload the page.
  4. Assert the diagram is restored (table rendered on canvas).
  5. Assert the "Diagram restored from your last session" notice is visible.
  6. Dismiss the notice; assert it disappears.
  7. Layout check + console-error check on the restored page.

Run:
  docker run --rm --network qa-DEFECT-013 --init --cap-drop ALL \
    --security-opt no-new-privileges --shm-size 1g --user "$(id -u):$(id -g)" \
    -v "$(pwd)":/work:ro -v "$(pwd)/qa-artifacts":/artifacts \
    asg-visual-qa:1.49.1 python /work/qa-tools/fr51_restore_test.py
"""
import json
import os
import re
import sys

from playwright.sync_api import sync_playwright

BASE_URL = "http://app-DEFECT-013:8080/"
ARTIFACTS = "/artifacts/DEFECT-013"
LOCAL_STORAGE_KEY = "database-diagram-webapp:latest-diagram"

DIAGRAM = {
    "version": "1.0.0",
    "diagram": {
        "id": "fr51-diagram-001",
        "name": "Restored Session Diagram",
        "tables": [
            {
                "id": "fr51-table-users",
                "name": "users",
                "x": 150,
                "y": 150,
                "width": 240,
                "height": 200,
                "columns": [
                    {
                        "id": "fr51-col-id",
                        "name": "id",
                        "type": "INTEGER",
                        "length": None,
                        "nullable": False,
                        "primaryKey": True,
                        "unique": False,
                        "defaultValue": None,
                        "comment": None,
                    },
                    {
                        "id": "fr51-col-email",
                        "name": "email",
                        "type": "VARCHAR",
                        "length": 255,
                        "nullable": True,
                        "primaryKey": False,
                        "unique": False,
                        "defaultValue": None,
                        "comment": None,
                    },
                ],
            }
        ],
        "relationships": [],
        "uniqueConstraints": [],
        "indexes": [],
        "createdAt": "2026-12-03T00:00:00.000Z",
        "updatedAt": "2026-12-03T00:00:00.000Z",
    },
}


def main():
    errors = []
    os.makedirs(ARTIFACTS, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox"])
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))

        # 1. Fresh load: empty canvas, no restore notice.
        page.goto(BASE_URL, wait_until="networkidle")
        page.wait_for_timeout(800)
        page.screenshot(path=f"{ARTIFACTS}/fr51-01-fresh-load.png", full_page=True)
        assert page.get_by_text(re.compile(r"Empty diagram canvas", re.I)).count() > 0, \
            "fresh canvas should show empty state"
        assert page.get_by_text(re.compile(r"Diagram restored from your last session", re.I)).count() == 0, \
            "no restore notice on fresh load"

        # 2. Persist a diagram to localStorage (as useDiagram does on change).
        # Pass a JSON STRING (not a JS object, which setItem would coerce to
        # "[object Object]" and break JSON.parse on restore).
        page.evaluate(
            "({k, v}) => localStorage.setItem(k, v)",
            {"k": LOCAL_STORAGE_KEY, "v": json.dumps(DIAGRAM)},
        )
        stored = page.evaluate(f"localStorage.getItem('{LOCAL_STORAGE_KEY}')")
        assert stored is not None, "localStorage write failed"
        assert json.loads(stored)["version"] == "1.0.0", "stored payload is not a valid diagram"

        # 3. Reload the page -> hook restores from localStorage on mount.
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(1200)
        page.screenshot(path=f"{ARTIFACTS}/fr51-02-after-reload.png", full_page=True)

        # 4. Assert the diagram is restored (table rendered on canvas).
        table = page.get_by_role("region", name=re.compile(r"Table users", re.I))
        table.wait_for(state="visible", timeout=10000)
        assert table.count() > 0, "restored table 'users' not found on canvas"
        assert page.get_by_text(re.compile(r"users", re.I)).count() > 0, "table name not visible"

        # 5. Assert the restore notice is visible.
        notice = page.get_by_text(re.compile(r"Diagram restored from your last session", re.I))
        assert notice.count() > 0, "restore notice not shown after reload"
        page.screenshot(path=f"{ARTIFACTS}/fr51-03-notice-visible.png", full_page=True)

        # 6. Dismiss the notice; assert it disappears.
        dismiss = page.get_by_role("button", name=re.compile(r"Dismiss restore notice", re.I))
        assert dismiss.count() > 0, "restore-notice dismiss button not found"
        dismiss.click()
        page.wait_for_timeout(500)
        page.screenshot(path=f"{ARTIFACTS}/fr51-04-notice-dismissed.png", full_page=True)
        assert page.get_by_text(re.compile(r"Diagram restored from your last session", re.I)).count() == 0, \
            "restore notice still visible after dismiss"

        # 7. Layout check + console errors on the restored page.
        sys.path.insert(0, "/skill")
        from visual_check import LayoutInspector  # noqa: E402
        inspector = LayoutInspector(page)
        defects = inspector.find_layout_defects()
        assert not defects, f"layout defects on restored page: {defects}"
        assert not errors, f"console errors: {errors}"

        browser.close()

    print("FR-51 localStorage restore: PASSED")
    print(f"Screenshots saved to {ARTIFACTS}")
    print(f"Console errors: {len(errors)}")
    sys.exit(0)


if __name__ == "__main__":
    main()
