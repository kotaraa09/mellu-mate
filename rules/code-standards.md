---
paths:
  - "**/*.{ts,tsx,js,jsx,mjs,cjs}"
  - "**/*.{py,rb,go,rs,java,kt,swift,cs,php,dart}"
  - "**/*.{c,h,cpp,hpp,sql,sh,vue,svelte}"
---

# Code standards

<!-- These load only when Claude touches a source file, which is the only time they
     apply. Everything without a paths: header loads on EVERY turn of EVERY session -
     so a standard about naming was being paid for on turns that wrote no code at all.
     The rules that must hold even when no file is open live in workflow.md. -->

- **Write the least that does the whole job.** Ask in this order and stop at the first yes: can it be left out, is it already in this project, does the language or platform do it, does an installed library do it, is there a well-kept library for it? Only then write your own. Hand-rolled dates, money, auth and parsers are where the debugging turns go; `/mellu:pick-library` vets a library.
- **Least never means unsafe.** Anything a person types or sends in is still checked in full, values that cannot exist included (a negative price, half a ticket), even when the page would not let them through. Keep the errors that would otherwise lose data, security, accessibility, and everything the user asked for by name.
- **Every changed line answers the request.** Remove what your own change left unused, and leave the rest as it was.
- **No new dependency without asking.** Name what it's for, what it replaces, and what it pulls in.
- **Match the surrounding code**, not your own preferences: naming, layout, error handling, comment density.
- **Delete code, don't comment it out.** Git remembers.
