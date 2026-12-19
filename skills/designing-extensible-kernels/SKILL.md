---
name: designing-extensible-kernels
description: 'Use when designing or refactoring a data-driven engine, simulation, moddable game, rule/workflow engine, or plugin platform where domain concepts are declared by data, scripts, or third parties rather than compiled into the core (可扩展内核, 数据驱动原语, 模组架构, 原语建模). Keeps the core down to 3-5 storage primitives, declares concrete concepts as named kinds with attributes and attributed links, attaches behavior to domain-neutral extension points, enforces a core-knows-no-kind-name guard test plus script key and size guards, and requires an ADR before adding a new primitive. Do not use for ordinary CRUD or fixed-schema business apps (use typed tables, 1:1 extension tables, shared domain services, organizing-code, and applying-design-patterns instead) to avoid the inner-platform / EAV anti-pattern. Guard test templates live in references/guards.md.'
---

# Designing Extensible Kernels

An extensible kernel keeps a small, fixed set of core storage primitives and pushes concrete domain concepts into declarative data and scripts. It stops a simulation, game engine, workflow runner, or plugin platform from turning into a tangle of hardcoded structs and special-case branches as new eras, rulesets, or plugins arrive.

## When to Use

- Designing or refactoring a moddable game, simulation engine, rule/workflow engine, or multi-plugin platform whose concepts are open-ended.
- Deciding whether a new domain concept belongs as a core type/table, a declared kind on an existing primitive, or a script on an extension point.
- Stopping core engine code from accumulating domain names, era-specific structs, or `if kind == "..."` branches.
- Setting up architecture guard tests and ADR gates so agents and contributors do not leak domain nouns back into the core.

### When NOT to Use

Do **not** apply this architecture to ordinary business apps, CRUD back-ends, or fixed-schema SaaS systems whose entities are owned by one team (orders, invoices, sessions, payouts). Replacing typed relational tables with generic entity-attribute-value (EAV) tables or JSONB bags destroys type safety, foreign keys, query plans, and migration clarity — the **inner-platform anti-pattern**.

Keep the boundaries between adjacent skills sharp:

- Where files and directories go, and what they are called → `organizing-code`.
- Eliminating duplicated branches or repeated flows inside ordinary business code → `applying-design-patterns`, shared domain services, or 1:1 extension tables.
- Building a kernel whose concepts are declared by external data, scenarios, or plugins → this skill.

## Pass the Gate

Before committing to a primitive kernel, all three checks must hold:

1. **Open concept set.** New kinds are supplied by data files, scenarios, mods, or third-party plugins — not just a closed enum owned by one product team.
2. **Shared storage mechanics.** Many concrete concepts share the same physical operations (placement, ownership, counting, graph traversal, periodic production, rollbackable mutation).
3. **Willingness to pay the runtime cost.** You accept replacing some compile-time type checks with load-time schema validation and automated guard tests.

If any check fails, use plain typed models, 1:1 extension tables, or a dedicated domain service instead.

## How It Works

### 1. Keep the Core to 3 to 5 Primitives by Storage Shape

Partition the core by **how data is stored and indexed**, never by business nouns:

- Spatial slot or coordinate container (only if the domain is spatial).
- Hierarchical actor/group node (parent/children tree).
- Asset/resource container split by physical form: countable fungibles, trait-bucketed quantities, and addressable individual instances.
- Directed typed links (`from` → `to`) with optional link attributes and cardinality constraints (`single_source`, `single_target`).

Do not copy another project's exact primitive list blindly. Omit any primitive your domain has no storage need for (a non-spatial workflow engine has no map cell).

### 2. Declare Concrete Concepts as Kinds, Never New Core Types

Every concrete concept is declared in data with a module-prefixed key (`<module>.<name>`) rather than a new core struct or table:

- Variations within a primitive live in typed or structured attributes and attributed links (for example, constitutional basis or voting threshold on a power link, rather than bespoke structs per office).
- Do not invent fixed top-level fields for domain roles (such as `leaders`, `stock`, or `head_of_state` on a generic node) when a resource or attributed link expresses the same thing uniformly.

### 3. Attach Behavior to Domain-Neutral Extension Points

Keep domain rules in scripts or plugins attached to explicit core extension points:

- Lifecycle/structural events, declarative periodic recipes with modifier hooks, queryable readout slots, and registered UI panels/actions.
- Core exposes **atomic, rollbackable mutations** (e.g., multi-input conversion that validates before mutating) and **domain-neutral hot-path algorithms** (batch periodic execution, graph pathfinding, ledger aggregation). Never push hot loops into scripts when a domain-neutral core primitive handles them cleanly.

### 4. Separate Data-Core Purity From Presentation Templates

Be strict where purity matters, and pragmatic where polish matters:

- **Data, simulation, and loader core:** zero module/domain names, zero allowlist. The core cannot know what kinds exist.
- **Presentation shell (UI/renderer):** may provide specialized layout templates (e.g., a newsreader or tech tree view) as long as they consume generic data shapes or documented readout slots instead of hardcoding a module's definition or button keys.

### 5. Guard Both Sides: Core Purity and Script Hygiene

Moving domain logic out of the core only prevents sprawl if **both** sides are guarded in CI:

- **Core purity guard:** dynamically discover every module name from manifest files (`mods/*/mod.toml`, `plugins/*/manifest.json`, etc.) and fail if any non-test core file contains a `<module>.` literal (ignoring asset filenames such as `.png` or `.toml`). Never hardcode a static list of three module prefixes — new modules will slip through.
- **Script key guard:** parse declared keys from module definition files and script registrations, then scan all scripts to reject any typo or undeclared `<module>.<key>` literal.
- **Script size & state hygiene:** cap script files (e.g., 800 lines) with a shrink-only allowlist so complexity does not simply migrate from core into giant scripts. Keep module-local script variables strictly for recomputable caches; store **all durable state** inside the core world so save/load stays trivial and consistent.

## Decision Ladder for New Requirements

When a new feature arrives, climb this ladder in order and stop at the lowest rung that works:

1. **Data only.** Add a kind, link, attribute, or declarative recipe in module definitions.
2. **Script on existing extension points.** Write module script logic using existing events, readouts, panels, and atomic world operations.
3. **Domain-neutral extension point or algorithm in core.** Add a generic capability (such as attributed links, a batch recipe runner, or graph pathfinding) that knows no business names.
4. **New core primitive (last resort).** Allowed only when no existing primitive's storage shape can represent the concept cleanly — and **requires an Architecture Decision Record (ADR)** explaining why existing primitives cannot hold it before writing code.

## Real Costs to Plan For

Every primitive kernel pays four concrete costs. Acknowledge and budget for them upfront:

1. **Compile-time types shift to load-time and test-time checks.** Misspelled attribute or kind keys compile cleanly; mitigate with schema loaders and the script key guard test.
2. **Hot-path performance overhead.** Generic containers and script bridges are slower than specialized structs; move hot batch loops into domain-neutral core engines.
3. **Cross-layer debugging.** Understanding one feature spans core code, declarative manifests, and scripts; keep scripts small and well-indexed.
4. **Save/load discipline.** Centralizing state in 3–5 core structures makes serialization easy only if scripts never hide durable state in local closures.

## Rolling Out: Guard Tests and ADRs

Do not rewrite a whole codebase in one jump. Add the guard tests first with a shrink-only allowlist, write an ADR for each primitive boundary, and migrate one legacy domain type at a time into declared kinds and links. Copy-ready guard test templates live in [references/guards.md](references/guards.md).

## Examples

A strategy simulation before adopting a primitive kernel:

```text
core/
  nation.rs       # hardcoded Nation struct with leaders, treasury, provinces
  person.rs       # separate Person table and PersonId
  population.rs   # separate Pop table and PopId
  buildings.rs    # separate Factory, Port, Barracks structs + if/match everywhere
```

The same simulation with a 4-primitive kernel:

```text
core/
  cell.rs         # spatial slot
  org.rs          # hierarchical group node
  resource.rs     # fungible / bucket / instance + dual-axis placement + ledger
  relation.rs     # directed typed links with attributes
modules/
  polity/         # declares nation, province, faction, party kinds + links
  people/         # declares person (instance resource) + head link
  economy/        # declares grain, steel, money (fungible) + recipes
  urban/          # declares factory, port, barracks (instance) + build orders
```

- `Person`, `Pop`, `Org.leaders`, and bespoke building structs disappear from the core.
- Adding a new era's institution (e.g., guild, syndicate, parliament) edits only `modules/` data and scripts; core code stays untouched and passes the dynamic prefix guard.

## Before You Finish

For every architecture change using this skill:

1. The gate holds: the concept set is genuinely open-ended, not an ordinary fixed-schema CRUD table forced into EAV.
2. Core code introduces no domain nouns or module-prefixed literals; any new core primitive has an approved ADR.
3. New features followed the 4-step decision ladder (data → script → generic extension point → ADR-backed primitive).
4. Presentation templates consume generic data or documented readout slots rather than hardcoding module definition keys.
5. Core purity guard dynamically reads all module manifests, and script guards check declared `<module>.<key>` references and the 800-line cap.
6. Scripts keep durable state inside the core world (module locals hold recomputable caches only).
