# HOMEBASE

- The app is one Expo (React Native, TypeScript) app under `expo/`, targeted at Android only; `web` stays in `expo/app.json` platforms solely because Quick view renders the web export. Why: the user wants a native Android app and no iOS or website work.
- Identity and membership are separate records: `User` is the account, `Membership` is one stay in one `Household` (leaving sets `leftAt`, rejoining adds a record). Every household-owned record carries `householdId` and screens read it only through `scoped()` and the active household from `useHouse()`. Why: one account across many households over time, with isolated household data, ready for Passport.
- All rules live as pure functions in `expo/lib/homebase/logic.ts` (State in, State out; a refused change returns the same State) and are tested in `logic.test.ts` with `bun test` from `expo/`. Screens change data only through `act()` in `store.ts`. Why: a backend can replace `store.ts` without touching screens or rules.
- Data is demonstration data from `seed.ts`, kept on the device by `store.ts`; no backend or payments until the user asks.
- The tab list is defined once in `expo/lib/tabs.ts`; create forms share one sheet route, `expo/app/add.tsx`, switched by its `kind` param.
