# Journal for Android

Use Node 22.13 or 24 and run `npm ci` from `mobile/`. Copy `.env.example` to `.env` and set the API base URL. The value is public and ends with `/api/v1`. The owner account is provisioned by the backend setup command.

Run `npm start` to start Metro and open the app with a compatible Android Expo client. Use a development or release build to verify Android biometrics, screen capture protection, and transitions between the app and system activities. App Store and iOS builds are outside this Android release. [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/)

Run `npm run typecheck` to check TypeScript and `npx expo export --platform android` to verify the Android bundle. On Termux, add `--no-bytecode` for a JavaScript-only check.
