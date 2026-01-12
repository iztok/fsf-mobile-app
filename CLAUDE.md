# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Primary Reference

See `AGENTS.md` for complete project documentation including architecture, commands, and development guidelines.

## Quick Reference

**Stack**: Expo 54, React 19, React Native 0.81, TypeScript, SQLite, React Native Paper

**Key Commands**:
```bash
npm run start      # Dev server
npm run ios        # iOS simulator
npm run android    # Android emulator
npm run lint       # ESLint
```

**Architecture**: Expo Router (file-based routing), SQLite (offline persistence), AuthContext (global state), ApiService (HTTP client with auth)
