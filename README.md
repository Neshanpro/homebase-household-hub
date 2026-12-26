# Homebase Household Hub

Build me an Android app,
### IMPORTANT: PLATFORM REQUIREMENTS

Build HOMEBASE as a **native Android mobile application**, not a responsive website or PWA.

Technology:
- Expo
- React Native
- TypeScript

Platform scope:
- Android is the only target for this first release.
- Prioritise Android phones and Android-native navigation patterns.
- Do not create a website, desktop dashboard or web-only interface.
- Do not prepare an iOS build, App Store configuration or iOS-specific screens.
- If the underlying framework is cross-platform, keep the code maintainable but focus development, testing and distribution exclusively on Android.

Design requirements:
- Mobile-first Android layouts.
- Native-feeling navigation and gestures.
- Proper Android status bar, navigation bar and safe-area handling.
- Touch-friendly buttons and controls.
- Smooth transitions and responsive interactions.
- Consistent HOMEBASE visual identity.

### PRODUCT ARCHITECTURE PREPARATION

Although this first release serves adults sharing a home, structure the application so that:

- A user has one persistent HOMEBASE account.
- A user can join and leave multiple households over time.
- Household membership and personal identity are separate.
- Household-specific data remains isolated.
- The architecture can eventually support HOMEBASE Passport.

Do not implement public ratings, tenant reputation scores or Passport sharing yet.

### FIRST RELEASE

Keep the original agreed HOMEBASE MVP:
- Household Dashboard
- Household Agreement
- Responsibilities
- Offers and Rewards
- Commitment Tracking
- Recognition
- Member Profiles
- Household Administration

Use demonstration data for the first prototype. Do not implement backend integrations or payment processing yet.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/6f49fc90-8a93-4250-91a2-fe2baa4e2f8b).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
