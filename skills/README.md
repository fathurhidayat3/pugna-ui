# Agent skills

Skills ship with the package so that a coding agent working in your project can
be taught Pugna once rather than re-derived from the docs every session.

## Install

Copy the skill into your project, beside your own:

```bash
cp -r node_modules/pugna-ui/skills/building-with-pugna .claude/skills/
```

It is model-invoked, so the agent reaches it on its own when it meets `pg-`
classes or is asked to build a screen. Nobody has to remember to type its name.

## What is here

- **building-with-pugna** — writing markup with Pugna: locating a component in
  the reference, quoting its anatomy, combining the variant, intent and size
  axes, and verifying that every class emitted is real.

The skill reads `llms.txt` and `llms-full.txt` from the installed package, so it
describes the version you have rather than whatever was current when it was
written.
