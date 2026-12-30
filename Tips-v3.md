# AI + Unified Diff Workflow Checklist (`Tips.md`)

Upload this file alongside your project scripts at the start of a new chat so we follow a zero-friction `diff` workflow.

---

## 1. Before Uploading Your Files
* **Verify UTF-8 encoding:** Check the bottom-right status bar in Sublime Text 4 (`"show_encoding": true`) and ensure all files are saved as **UTF-8** (not `Windows 1252`).
* **Upload exact disk versions:** Upload the exact files currently on disk so line numbers and surrounding context match 1-to-1.
* **Name the target files:** Mention the exact filenames (e.g., `deal.html`, `app.py`) in your first prompt—and mention any renames—so `--- a/...` and `+++ b/...` headers match your folder.
* **Close or reload open files:** Save and close (or reload) target files in your editor before and after applying patches so disk state stays in sync.

---

## 2. How to Deliver & Apply Patches Cleanly
* **Avoid copy-pasting raw diffs from browser chat:** Browser copy-paste often strips the single leading space (`" "`) on blank context lines, causing `git apply` to fail with `corrupt patch`.
* **Best delivery method (no `.git` folder required):**
  * **Option A (File upload / download):** Save or download the `.patch` file directly rather than copying from a chat code block.
  * **Option B (Python generator command):** Have the AI output a single-line Python command using `difflib.unified_diff` that reads the local file on disk, writes the `.patch` file directly in UTF-8, and runs `git apply`.

---

## 3. Windows `cmd.exe` One-Liner Rules
When running `python -c "..."` in Windows `cmd.exe`:
* **Keep it on one single line:** Never include literal newlines inside `python -c "..."`.
* **Avoid all backslashes and literal quotes inside strings:** `cmd.exe` does not treat `"` as an escaped quote—it toggles quote mode on every `"` and passes backslashes literally to Python, causing `SyntaxError` or broken matches. Build special characters at runtime using `chr(...)`:
  * `q = chr(34)` for double quotes (`"`)
  * `sq = chr(39)` for single quotes (`'`)
  * `nl = chr(10)` for newlines (`\n`)
  * `lt = chr(60)` and `gt = chr(62)` for `<` and `>`
  * `amp = chr(38)` and `dl = chr(36)` and `bt = chr(96)` for `&`, `$`, and backticks
* **Assert target blocks before writing:** Add `assert old_block in s, 'Target block not found'` before generating the patch so a stale file or unmatched string fails loudly instead of silently writing an empty patch.
* **Stay under ~8,000 characters:** Split large writes into two short commands (using `'w'` then `'a'`) to stay below the 8,191-character `cmd.exe` command-line limit.
* **Match native line endings:** Open `.patch` files with `newline=nl` (`chr(10)`) and use `git apply --ignore-whitespace --check step.patch` before running `git apply --ignore-whitespace step.patch`.

---

## 4. Safe Incremental Refactoring Order
1. **Unify duplicate entry points** (e.g., file input + clipboard paste into one loader).
2. **Fix variable scope & remove dead code** (eliminate accidental globals and commented-out blocks).
3. **Modularize monolithic functions** into small, stateless single-purpose functions.
4. **Centralize magic numbers & coordinates** into a single `CONFIG` object at the top of the file.
5. **Add user-facing safeguards & documentation** (clear warning states and a `code-doc.md`).

---

## 5. Local Web Apps & Web Workers
* **Serve over HTTP, not `file://`:** Chrome blocks `new Worker(...)` and local `importScripts(...)` when an HTML file is opened directly via `file://`. Run a local server (e.g., `python -m http.server 8000` or `http-server`) in your project folder during testing.
* **Verify relative worker paths:** If the HTML page lives in a subfolder (e.g., `pixel9/deal.html`) while scripts live in `../js/`, resolve the worker path relative to the page location and attach an `error` listener to log failures visibly.

---

## 6. Quick Recovery & Cleanup Commands
* **Check a patch without modifying files:** `git apply --check changes.patch`
* **Undo a patch that was just applied:** `git apply -R changes.patch`
* **Discard local uncommitted edits and restore clean HEAD:** `git checkout -- deal.html`
* **Remove temporary `.patch` files before committing:** `del *.patch` (Windows `cmd.exe`) or `rm -f *.patch` (Linux/bash)
* **Generate your own diff after manual edits (no repo needed):**
  `git diff --no-index old_file.py new_file.py > my_changes.patch`
