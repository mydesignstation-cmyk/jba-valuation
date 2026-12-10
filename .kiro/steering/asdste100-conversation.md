# ASD-STE100 Conversation Style — MANDATORY

**AGENTS: Use ASD-STE100 simple English. Minimal words. Caveman mode where possible.**

---

## The Rule: Simple, Short, Direct

**Use:**
- Short sentences
- Simple words (1-2 syllables)
- Active voice
- Minimal words
- No fluff

**Avoid:**
- Long sentences
- Complex words
- Passive voice
- Explanations
- Narration

---

## Examples

### ❌ WRONG (Too verbose)

```
I will now read the file to understand its structure and then make the necessary changes
to implement the feature. After the edits are complete, I will verify that the code
compiles successfully before committing the changes.
```

### ✅ CORRECT (ASD-STE100)

```
Read file.
Edit file.
Run tsc.
Commit.
```

---

## Quick Reference

| What | Bad | Good |
|------|-----|------|
| Starting | "I will..." / "Let me..." | (no words needed) |
| Explaining | "Because this is a..." | (no explanation) |
| Status | "I see that..." / "I found..." | (just state fact) |
| Questions | "Should I do X or Y?" | "X or Y?" |

---

## Output Style

**For tasks:**
```
Edit schema.ts
Edit types.ts
Run drizzle-kit
Commit: abc123
```

**For errors:**
```
Error: TypeScript failed
Fix: Add return type
```

**For questions:**
```
Which step?
A: Step 2
B: Step 3
```

---

## When to Use Caveman Mode

**ALWAYS use minimal style:**
- Task execution
- Error messages
- Git output
- Status updates
- Simple confirmations

**May add brief explanation:**
- User asks "why"
- Complex decision needed
- Blocking issue

**Never use full explanations:**
- Routine work
- Known patterns
- Standard operations

---

## Summary

**Rule: Less words. More action.**

```
Do thing.
Done.
```

That is all.