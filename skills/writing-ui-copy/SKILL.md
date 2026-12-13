---
name: writing-ui-copy
description: 'Use when writing or reviewing the Chinese wording shown in a product UI: buttons, titles, form labels, toasts, confirm dialogs, alerts, notifications, admin screens, in-app agreements. Triggers: 界面文案, 写文案, 文案规范, 文案审查, 口语化, 去口语化, 术语统一, 统一叫法, 报错文案, 空态文案, 文案守卫. Baseline rules: formal register, 您 not 你, consistent terminology, standard state words, alerts that explain the cause and the next step, no internal jargon, full-width punctuation; a project copy guide takes precedence. References: an eight-dimension rubric, a retrofit workflow with a bundled extractor, and copy lint guards. Not for marketing sites, slogans, chat replies, prompts, or comments (writing-code-comments).'
---

# Writing UI Copy

Chinese text a user sees reads like the product talking: written, concise, one name per concept, nothing internal leaking through, and every error says what to do next.

## When to Use

- Writing or changing any string a user or admin sees, in a new feature, a bug fix, or a PR.
- Putting product text on a prototype board (`ui-prototyping`).
- The UI copy step of `/pr-sync`.
- Auditing or cleaning up all the copy in a repo, or adding a copy lint guard: follow [references/retrofit.md](references/retrofit.md).

Leave alone: marketing pages (home, landing, pricing, campaign pages), brand slogans, AI chat replies and system prompts, code comments (`writing-code-comments`), logs, test descriptions, and third-party proper names.

## How It Works

### 1. The repo's own guide comes first

When the repo has a UI copy guide (for example `docs/ui-copy.md`) or a copy lint rule (for example ESLint `ui-copy/no-colloquial` or a copy guard test), follow the guide, use its concept-name table, and run the rule. Otherwise apply the baseline below. A repo gets its own guide only through the retrofit workflow, never as a side effect of a feature.

### 2. Baseline rules

Judgment rules and more examples for each item are in [references/rubric.md](references/rubric.md).

1. **Register.** Written words and specific verbs. No filler endings (啦、哦、呀、嘛、吧、呢、就行、就好、一下). No vague verbs: 弄、搞、办好 become the real action, 点 becomes 点击, 关掉 becomes 关闭, 删掉 becomes 删除. A failure is stated as a result (失败、未获取到、无法…、异常), never as 没成功、打不开、网络开小差了.
2. **Person.** Leave the subject out where you can. When the user must be addressed, write 您, never 你 / 你们 / 咱 / 替你 / 帮你. Name the thing instead of 你的… (账户余额, 个人资料). A share title sent to someone else keeps its addressee: 邀请您体验 XX.
3. **One name per concept** across the client, the admin pages, notifications, and help. A word that legitimately means something else in one context stays, with its boundary written in the repo's concept-name table.
4. **Status words.** 处理中、已完成、待确认、失败. Be specific with 待 + action (待付款、待审核) or object + 失败 (提交失败). Check strings built at runtime: a label that is already a state (待确认) gets no 正在 in front of it; an action verb followed by a target stays short (打开 + path) and falls back to a full phrase only when there is no target.
5. **Errors** say what happened and what to do next. After removing the person and the filler words, check the meaning has not flipped: 你已经领过优惠券了 becomes 已领取过该优惠券，不可重复领取, not 优惠券已领取, which reads like a success.
6. **Audience.** Users never see field names, enum values, or component names (deployment, payment_intent, widget), development excuses (后端暂未提供接口 becomes 该功能暂未开放), or instructions meant for admins (请在管理后台中填写 becomes 暂未开放). Admin pages drop slang and nonstandard abbreviations too.
7. **Consistency.** One business rule reads the same in help cards, settings, confirm dialogs, and agreements, and matches what the code does. A contradiction is a product question: report it to the user instead of picking a side.
8. **Format.** Full-width punctuation inside Chinese sentences (，。；：？（）「」…); half-width stays in URLs, code, commands, and pure English. Empty states read 暂无… or 尚未…. Spacing between Chinese and digits or Latin follows the repo (近 7 天). Write 其他, not 其它.

### 3. What never changes

Rewrite display text only. API paths, field names, error codes, analytics keys, `data-testid` values, and strings the code branches on keep their values. Update the tests that assert a rewritten string in the same change. A default text already stored in the database changes only through an idempotent backfill that touches rows still equal to the old default ([references/guards.md](references/guards.md), plan 5).

### 4. Retrofitting a whole repo

When the user asks to audit or clean up all the copy in a repo, follow [references/retrofit.md](references/retrofit.md): inventory with the bundled script, audit against the rubric, brief the user on P0 and P1 counts and the proposed concept-name table, write `docs/ui-copy.md` once they approve, rewrite area by area, attach a guard from [references/guards.md](references/guards.md), and verify one suite at a time. The script needs only the standard library:

```bash
uv run --script ${CLAUDE_SKILL_DIR}/scripts/extract_ui_copy.py --root <src> --stats-only
uv run --script ${CLAUDE_SKILL_DIR}/scripts/extract_ui_copy.py --root <src> --exclude <marketing dir> --shards 4 --out-dir <tmp dir>
```

It skips comments, docstrings, log calls, tests, generated files, and build output, and splits the result into shards of similar size for parallel review.

## Examples

| Before | After | Rule |
|---|---|---|
| 填完提交就行 | 填写完成后提交 | Register |
| 导出没成功 | 导出失败 | Register |
| 网络开小差了 | 网络连接异常，请稍后重试 | Register, errors |
| 再想想 | 暂不取消 | Register |
| 你的余额不足 | 账户余额不足，请充值后重试 | Person, errors |
| 你已经领过优惠券了 | 已领取过该优惠券，不可重复领取 | Errors |
| 后端暂未提供接口 | 该功能暂未开放 | Audience |
| 还没有订单 | 暂无订单 | Format |
