# Git Commit Guidelines

Every commit in `ihc-toy` uses a single subject line following a strict subset of the Conventional Commits specification.

## Rules

1. **Format:** `<type>: <description>` only (no scope, no breaking change indicator, no body, and no footers).
2. **Allowed Types:** `feat`, `fix`, `chore`, `docs`, `style`, `refactor`, `perf`, `test`, or `build`.
3. **Style:** Extremely concise, imperative present tense (e.g., `add`, `remove`, `update`), starting with a lowercase letter, with no trailing period.
4. **Content:** State only the action performed and the primary object affected. Exclude adjectives or contextual terms describing the previous state (such as `unused`, `old`, `redundant`, `unnecessary`, or `existing`).

## Examples

- Good: `add purchase invoice validation`
- Avoid: `feat(purchase): add new purchase invoice validation.`
- Good: `remove duplicate mapper helper`
- Avoid: `refactor: remove unused old mapper helper`
