# Make the repository private (Requirements 13.8, 13.9, 13.14)

The repository is public today. Scan the full history first, rotate anything found, then make it private. The scan in task 1.5 (gitleaks, 393 commits, no leaks) is a start. Repeat it before this change because history has grown since.

## 1. Scan the full history

Run on your computer, in a fresh clone that contains all branches and tags:

```bash
git clone --mirror https://github.com/<owner>/have-small-bytes.git hsb-mirror.git
cd hsb-mirror.git

# Option A: gitleaks (secrets are masked with --redact)
gitleaks detect --source . --log-opts="--all" --redact --report-format json --report-path ../gitleaks-report.json

# Option B: trufflehog (only verified or all results, redacted output is the default for most detectors)
trufflehog git file://$(pwd) --no-update --json > ../trufflehog-report.json
```
Run both if you want a second opinion. Keep the report files out of the repository and delete them after the review. They can contain fragments of secrets.

## 2. Handle findings

For each finding, even if it looks old or already unused:
1. Treat the value as exposed. **Rotate it at the provider** (database password, API keys, tokens, `PAYLOAD_SECRET`, `NEXTAUTH_SECRET`, SSH keys). Do not rely on history rewriting.
2. Update the new value in `/opt/hsb/shared/.env` and the password manager, then reload: `pm2 reload hsb-web --update-env`.
3. Optionally remove the value from history with `git filter-repo`, after the rotation, and force-push only with the owner's approval. Forks and clones keep the old data, so rotation is the real fix.
4. Add a rule to `.gitleaks.toml` only for confirmed false positives, with a short reason.

Record the date, tool, number of commits scanned and the outcome (for example "no findings" or the list of rotated secrets by name, never by value) in `docs/decisions.md` under "Later records".

## 3. Set the repository private

GitHub: Settings, General, Danger Zone, Change visibility, Make private. Then check:
- GitHub Actions still runs (private repositories use the free minutes allowance, which is subject to change, see `docs/infrastructure.md`).
- Dependabot (`.github/dependabot.yml`) is enabled in Settings, Code security.
- The deploy secrets (SSH key, host) are stored as Actions secrets, not in files.
- Any badge or link that points to the public repository is updated.

## 4. After

`.gitignore` already ignores `.env*` (except `.env.example`). Keep the `gitleaks detect --redact` step in CI so a secret cannot slip in again.
