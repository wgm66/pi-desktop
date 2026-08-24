# Sigil Context — pi-desktop
> Profile: **builder** | Generated: Apr 15, 2026, 12:34 AM | ~2707 tokens

---

## Project Overview

**Name**: pi-desktop
**Type**: frontend
**Active rules**: 21 | **Open tasks**: 0 | **Open debt**: 0

---

## Architecture Rules

**Adapter-wrapped externals** [WARNING]
  External API and service access must go through defined adapter or service modules.
  *Check*: Direct HTTP/SDK calls outside of adapter or service directories (threshold: 0)

**Component single responsibility** [WARNING]
  Components should either fetch data OR render UI, not both. Use container/presentational split or hooks.
  *Check*: Component handles both data fetching and complex rendering logic

**Explicit over implicit** [WARNING]
  Prefer explicit behavior over magic, auto-registration, or hidden side effects.
  *Check*: Functions with undeclared side effects or implicit behavior

**Extend before creating** [WARNING]
  Extend existing abstractions before creating new parallel ones. Check what exists first.
  *Check*: New file/class/module created when existing one covers the use case

**Focused modules** [WARNING]
  Avoid large multi-purpose files. Each module should have a single clear responsibility.
  *Check*: Any file exceeds line threshold (threshold: 300 lines)

**Framework-independent domain** [WARNING]
  Core domain and business logic must not depend on framework-specific APIs. Keep domain logic portable.
  *Check*: Domain or model files import framework-specific modules (threshold: 0)

**No logic duplication** [WARNING]
  Do not duplicate business logic across features or modules. Extract shared logic.
  *Check*: Same logical operation implemented in more than one location (threshold: 0 duplicates)

**Prefer existing patterns** [WARNING]
  Follow established project patterns. Introducing a new pattern requires a recorded decision justifying it.
  *Check*: New pattern introduced without a decision entry justifying divergence

**Shared UI via design system** [WARNING]
  Common UI patterns (buttons, modals, forms, inputs) should be shared components, not reimplemented per feature.
  *Check*: Duplicate UI component patterns implemented in multiple feature directories

**State management boundaries** [WARNING]
  Local state for UI-only concerns, shared/global state for data shared across components.
  *Check*: Local component state used for cross-component data or global state used for single-component UI

**API calls in service layer only** [VIOLATION]
  All HTTP/fetch/API calls must go through dedicated service or API modules, never directly in components.
  *Check*: fetch/axios/HTTP calls found outside dedicated service/api directory

**Clear layer boundaries** [VIOLATION]
  Maintain clear separation between data, business logic, and presentation layers.
  *Check*: Single file serves multiple architectural layers

**Integrate, don't parallel** [VIOLATION]
  New code must integrate into existing architecture. Do not create parallel systems for the same concern.
  *Check*: New directory structure mirrors existing one for the same concern

**Isolate data access** [VIOLATION]
  Data access and persistence must be isolated from presentation and business logic layers.
  *Check*: Files in presentation layers import directly from ORM, database, or query modules (threshold: 0 direct imports)

**No business logic in components** [VIOLATION]
  Components should not contain business logic beyond simple rendering conditionals.
  *Check*: Component contains calculations, transformations, or validation logic exceeding threshold (threshold: 15 lines)

**No business logic in handlers** [VIOLATION]
  Business logic must not live in UI components, route handlers, or controllers. These layers delegate to services.
  *Check*: Functions in UI/route/controller files performing non-rendering logic exceed threshold (threshold: 20 lines)

**No direct DOM manipulation** [VIOLATION]
  Use framework APIs (refs, hooks) instead of direct DOM API calls.
  *Check*: Direct document.querySelector or DOM API usage outside of explicitly scoped refs or hooks

**No hidden shared state** [VIOLATION]
  Do not introduce shared mutable state that is not explicitly declared and managed.
  *Check*: Module-level mutable variables accessed by multiple consumers (threshold: 0)

**No unauthorized cross-feature imports** [VIOLATION]
  Cross-feature imports are prohibited unless explicitly allowed in the cross_feature_allowlist in config.
  *Check*: Import from features/X inside features/Y without allowlist entry (threshold: 0)

**Scoped feature logic** [VIOLATION]
  Feature logic must remain within its designated feature boundary. No reaching into other features.
  *Check*: Feature directory imports from another feature's internal modules (threshold: 0 cross-imports)

**Debt must be tracked** [INFO]
  Temporary workarounds, hacks, and shortcuts must be logged as technical debt entries in Sigil.
  *Check*: TODO/HACK/FIXME/WORKAROUND comments without corresponding Sigil debt entry (threshold: 0 untracked)

---

## Constraints

- **Clear module boundaries**: Every module must have a clear single responsibility. If you can't describe what a module does in one sentence, split it.
- **Code must be readable by others**: Write code as if the next person reading it has no context. Clear naming, clear structure, minimal cleverness.
- **Consistency with existing structure**: Match existing project conventions for file naming, directory structure, export patterns, and code style.
- **Explicit over implicit**: Prefer explicit function calls, explicit configuration, and explicit error handling over convention-based magic.
- **Justify new patterns**: Do not introduce a new way of doing something that already has an established pattern. If a new pattern is needed, record the decision.
- **No duplicate validation**: Validation rules for a given data shape should exist in exactly one place and be reused, not reimplemented.
- **No silent fallback logic**: When an operation fails, surface the failure explicitly. Do not silently fall back to default behavior that hides the problem.
- **No unnecessary dependencies**: Do not add dependencies for functionality that can be reasonably implemented in-project or already exists in current dependencies.
- **Preserve backward compatibility**: Do not break existing functionality or interfaces unless explicitly authorized and documented with a decision record.
- **Small focused functions**: Functions should do one thing. If a function needs a comment explaining what a section does, that section should be its own function.

---

## Anti-Patterns to Avoid

**Cross-layer imports** [WARNING]
  Presentation code imports from data layer, or data layer imports from business logic.
  *Why harmful*: Destroys architectural boundaries. Makes it impossible to swap implementations or test layers independently.
  *Signals*: Component file imports database model; Route handler imports UI component; ORM entity imported in utility module
  *Resolution*: Introduce an interface/contract layer. Presentation talks to business logic through service interfaces; business logic talks to data through repository interfaces.

**Duplicated business logic** [WARNING]
  Same logical operation implemented in multiple files or features.
  *Why harmful*: Bug fixes must be applied in multiple places; divergence is inevitable and creates subtle bugs.
  *Signals*: Similar function names across features; Copy-pasted code blocks with minor variations; Same validation rules in multiple files
  *Resolution*: Extract shared logic into a dedicated shared module scoped to the domain (e.g., shared/pricing/calculateDiscount.ts), not a generic utils dump.

**Feature-specific utility dumping** [WARNING]
  Generic utility functions defined inside feature directories, then imported by other features.
  *Why harmful*: Creates invisible coupling between features. Makes refactoring dangerous because dependency graph is hidden.
  *Signals*: features/auth/utils.ts imported by features/billing/; Generically-named functions (formatDate, parseInput) living inside specific feature dirs
  *Resolution*: Move truly shared utilities to a shared/ or lib/ directory. If a utility is only used by one feature, keep it there but do not export it.

**God files** [WARNING]
  Single file handling multiple unrelated responsibilities, typically 300+ lines.
  *Why harmful*: Merge conflicts, cognitive overload, impossible to test in isolation, hard to navigate.
  *Signals*: Files over 300 lines; Files with 5+ exported functions serving different purposes; Filenames like helpers.ts, utils.ts, common.ts
  *Resolution*: Split by domain responsibility, not by arbitrary line count. A 400-line file with one cohesive purpose is fine. A 200-line file doing three unrelated things is not.

**Hidden state coupling** [WARNING]
  Modules share state through module-level variables, singletons, or global objects without explicit declaration.
  *Why harmful*: Order-dependent execution, impossible to test in isolation, race conditions, mysterious bugs.
  *Signals*: let at module scope modified by exported functions; Singleton patterns without dependency injection; Global/window properties for state sharing
  *Resolution*: Make state ownership explicit. Use dependency injection, context providers, or explicit state containers with clear read/write interfaces.

**Inconsistent naming** [WARNING]
  Same concept has different names across the codebase (user/account/member, create/add/insert).
  *Why harmful*: Developers and agents cannot find related code. Assumptions about behavior diverge across the codebase.
  *Signals*: Multiple names for the same domain concept; Same operation named differently across features; Inconsistent casing conventions
  *Resolution*: Establish a domain glossary as a sigil pattern entry. Refactor to canonical terms. Add a constraint: use canonical terms from the domain glossary.

**Inline business logic in UI/controllers** [WARNING]
  Route handlers or UI components contain business rules, calculations, or complex conditionals.
  *Why harmful*: Cannot reuse the logic, cannot test without rendering or routing, business rules become invisible to review.
  *Signals*: if/else chains in render functions; Price calculations in API handlers; Auth checks scattered across components
  *Resolution*: Extract to a dedicated service or domain function. The handler/component should only call the service and map results to response or UI.

**Untracked technical shortcuts** [WARNING]
  TODO, HACK, FIXME, or temporary code with no corresponding tracking entry.
  *Why harmful*: Temporary solutions become permanent by default. No visibility into accumulated shortcuts.
  *Signals*: TODO/HACK/FIXME comments in code; Comments with 'temporary' or 'workaround'; Hardcoded values with 'fix later' notes
  *Resolution*: Every shortcut gets a `sigil debt add` entry at creation time. Include the file, the reason, and what the proper fix looks like.

---

*Generated by Sigil — do not edit this section manually*

<!-- SIGIL:START -->
# Sigil Context — pi-desktop
> Profile: **builder** | Generated: Apr 15, 2026, 12:34 AM | ~2724 tokens

---

## Project Overview

**Name**: pi-desktop
**Type**: frontend
**Active rules**: 21 | **Open tasks**: 0 | **Open debt**: 0

---

## Architecture Rules

**Adapter-wrapped externals** [WARNING]
  External API and service access must go through defined adapter or service modules.
  *Check*: Direct HTTP/SDK calls outside of adapter or service directories (threshold: 0)

**Component single responsibility** [WARNING]
  Components should either fetch data OR render UI, not both. Use container/presentational split or hooks.
  *Check*: Component handles both data fetching and complex rendering logic

**Explicit over implicit** [WARNING]
  Prefer explicit behavior over magic, auto-registration, or hidden side effects.
  *Check*: Functions with undeclared side effects or implicit behavior

**Extend before creating** [WARNING]
  Extend existing abstractions before creating new parallel ones. Check what exists first.
  *Check*: New file/class/module created when existing one covers the use case

**Focused modules** [WARNING]
  Avoid large multi-purpose files. Each module should have a single clear responsibility.
  *Check*: Any file exceeds line threshold (threshold: 300 lines)

**Framework-independent domain** [WARNING]
  Core domain and business logic must not depend on framework-specific APIs. Keep domain logic portable.
  *Check*: Domain or model files import framework-specific modules (threshold: 0)

**No logic duplication** [WARNING]
  Do not duplicate business logic across features or modules. Extract shared logic.
  *Check*: Same logical operation implemented in more than one location (threshold: 0 duplicates)

**Prefer existing patterns** [WARNING]
  Follow established project patterns. Introducing a new pattern requires a recorded decision justifying it.
  *Check*: New pattern introduced without a decision entry justifying divergence

**Shared UI via design system** [WARNING]
  Common UI patterns (buttons, modals, forms, inputs) should be shared components, not reimplemented per feature.
  *Check*: Duplicate UI component patterns implemented in multiple feature directories

**State management boundaries** [WARNING]
  Local state for UI-only concerns, shared/global state for data shared across components.
  *Check*: Local component state used for cross-component data or global state used for single-component UI

**API calls in service layer only** [VIOLATION]
  All HTTP/fetch/API calls must go through dedicated service or API modules, never directly in components.
  *Check*: fetch/axios/HTTP calls found outside dedicated service/api directory

**Clear layer boundaries** [VIOLATION]
  Maintain clear separation between data, business logic, and presentation layers.
  *Check*: Single file serves multiple architectural layers

**Integrate, don't parallel** [VIOLATION]
  New code must integrate into existing architecture. Do not create parallel systems for the same concern.
  *Check*: New directory structure mirrors existing one for the same concern

**Isolate data access** [VIOLATION]
  Data access and persistence must be isolated from presentation and business logic layers.
  *Check*: Files in presentation layers import directly from ORM, database, or query modules (threshold: 0 direct imports)

**No business logic in components** [VIOLATION]
  Components should not contain business logic beyond simple rendering conditionals.
  *Check*: Component contains calculations, transformations, or validation logic exceeding threshold (threshold: 15 lines)

**No business logic in handlers** [VIOLATION]
  Business logic must not live in UI components, route handlers, or controllers. These layers delegate to services.
  *Check*: Functions in UI/route/controller files performing non-rendering logic exceed threshold (threshold: 20 lines)

**No direct DOM manipulation** [VIOLATION]
  Use framework APIs (refs, hooks) instead of direct DOM API calls.
  *Check*: Direct document.querySelector or DOM API usage outside of explicitly scoped refs or hooks

**No hidden shared state** [VIOLATION]
  Do not introduce shared mutable state that is not explicitly declared and managed.
  *Check*: Module-level mutable variables accessed by multiple consumers (threshold: 0)

**No unauthorized cross-feature imports** [VIOLATION]
  Cross-feature imports are prohibited unless explicitly allowed in the cross_feature_allowlist in config.
  *Check*: Import from features/X inside features/Y without allowlist entry (threshold: 0)

**Scoped feature logic** [VIOLATION]
  Feature logic must remain within its designated feature boundary. No reaching into other features.
  *Check*: Feature directory imports from another feature's internal modules (threshold: 0 cross-imports)

**Debt must be tracked** [INFO]
  Temporary workarounds, hacks, and shortcuts must be logged as technical debt entries in Sigil.
  *Check*: TODO/HACK/FIXME/WORKAROUND comments without corresponding Sigil debt entry (threshold: 0 untracked)

---

## Constraints

- **Clear module boundaries**: Every module must have a clear single responsibility. If you can't describe what a module does in one sentence, split it.
- **Code must be readable by others**: Write code as if the next person reading it has no context. Clear naming, clear structure, minimal cleverness.
- **Consistency with existing structure**: Match existing project conventions for file naming, directory structure, export patterns, and code style.
- **Explicit over implicit**: Prefer explicit function calls, explicit configuration, and explicit error handling over convention-based magic.
- **Justify new patterns**: Do not introduce a new way of doing something that already has an established pattern. If a new pattern is needed, record the decision.
- **No duplicate validation**: Validation rules for a given data shape should exist in exactly one place and be reused, not reimplemented.
- **No silent fallback logic**: When an operation fails, surface the failure explicitly. Do not silently fall back to default behavior that hides the problem.
- **No unnecessary dependencies**: Do not add dependencies for functionality that can be reasonably implemented in-project or already exists in current dependencies.
- **Preserve backward compatibility**: Do not break existing functionality or interfaces unless explicitly authorized and documented with a decision record.
- **Small focused functions**: Functions should do one thing. If a function needs a comment explaining what a section does, that section should be its own function.

---

## Anti-Patterns to Avoid

**Cross-layer imports** [WARNING]
  Presentation code imports from data layer, or data layer imports from business logic.
  *Why harmful*: Destroys architectural boundaries. Makes it impossible to swap implementations or test layers independently.
  *Signals*: Component file imports database model; Route handler imports UI component; ORM entity imported in utility module
  *Resolution*: Introduce an interface/contract layer. Presentation talks to business logic through service interfaces; business logic talks to data through repository interfaces.

**Duplicated business logic** [WARNING]
  Same logical operation implemented in multiple files or features.
  *Why harmful*: Bug fixes must be applied in multiple places; divergence is inevitable and creates subtle bugs.
  *Signals*: Similar function names across features; Copy-pasted code blocks with minor variations; Same validation rules in multiple files
  *Resolution*: Extract shared logic into a dedicated shared module scoped to the domain (e.g., shared/pricing/calculateDiscount.ts), not a generic utils dump.

**Feature-specific utility dumping** [WARNING]
  Generic utility functions defined inside feature directories, then imported by other features.
  *Why harmful*: Creates invisible coupling between features. Makes refactoring dangerous because dependency graph is hidden.
  *Signals*: features/auth/utils.ts imported by features/billing/; Generically-named functions (formatDate, parseInput) living inside specific feature dirs
  *Resolution*: Move truly shared utilities to a shared/ or lib/ directory. If a utility is only used by one feature, keep it there but do not export it.

**God files** [WARNING]
  Single file handling multiple unrelated responsibilities, typically 300+ lines.
  *Why harmful*: Merge conflicts, cognitive overload, impossible to test in isolation, hard to navigate.
  *Signals*: Files over 300 lines; Files with 5+ exported functions serving different purposes; Filenames like helpers.ts, utils.ts, common.ts
  *Resolution*: Split by domain responsibility, not by arbitrary line count. A 400-line file with one cohesive purpose is fine. A 200-line file doing three unrelated things is not.

**Hidden state coupling** [WARNING]
  Modules share state through module-level variables, singletons, or global objects without explicit declaration.
  *Why harmful*: Order-dependent execution, impossible to test in isolation, race conditions, mysterious bugs.
  *Signals*: let at module scope modified by exported functions; Singleton patterns without dependency injection; Global/window properties for state sharing
  *Resolution*: Make state ownership explicit. Use dependency injection, context providers, or explicit state containers with clear read/write interfaces.

**Inconsistent naming** [WARNING]
  Same concept has different names across the codebase (user/account/member, create/add/insert).
  *Why harmful*: Developers and agents cannot find related code. Assumptions about behavior diverge across the codebase.
  *Signals*: Multiple names for the same domain concept; Same operation named differently across features; Inconsistent casing conventions
  *Resolution*: Establish a domain glossary as a sigil pattern entry. Refactor to canonical terms. Add a constraint: use canonical terms from the domain glossary.

**Inline business logic in UI/controllers** [WARNING]
  Route handlers or UI components contain business rules, calculations, or complex conditionals.
  *Why harmful*: Cannot reuse the logic, cannot test without rendering or routing, business rules become invisible to review.
  *Signals*: if/else chains in render functions; Price calculations in API handlers; Auth checks scattered across components
  *Resolution*: Extract to a dedicated service or domain function. The handler/component should only call the service and map results to response or UI.

**Untracked technical shortcuts** [WARNING]
  TODO, HACK, FIXME, or temporary code with no corresponding tracking entry.
  *Why harmful*: Temporary solutions become permanent by default. No visibility into accumulated shortcuts.
  *Signals*: TODO/HACK/FIXME comments in code; Comments with 'temporary' or 'workaround'; Hardcoded values with 'fix later' notes
  *Resolution*: Every shortcut gets a `sigil debt add` entry at creation time. Include the file, the reason, and what the proper fix looks like.

---

## Recent Session Work

**Apr 15, 2026, 12:34 AM** (agent: unknown)
  no changes detected

---

*Generated by Sigil — do not edit this section manually*
<!-- SIGIL:END -->
