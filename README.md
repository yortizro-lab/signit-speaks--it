# SignIt

iOS + Android app that uses the phone camera to translate American Sign Language (ASL) into live text and, optionally, spoken voice.

- `mobile/`: Expo (React Native, TypeScript) app: accounts, live camera translation, text + text-to-speech, one-tap account deletion.
- `server/`: Node/Express API: email+password accounts (bcrypt + JWT, SQLite) and a proxy to the OpenAI vision API. The OpenAI key lives only on the server, never in the app.

## How live translation works

Press and hold the button while the person signs, and release when they finish. While it is held, the app continuously captures a burst of 3 small frames (~250 ms apart), sends each burst to `POST /api/translate` (capturing never pauses for the network, and requests already sent still finish after you release), and the server asks an OpenAI vision model (default `gpt-4o`) for the English translation. New text is appended to the transcript and spoken with the device's built-in voice (`expo-speech`). Low-confidence or empty results are ignored.

> Honest limitation: a general vision model, not a purpose-built sign recognizer, does the translating. Expect it to work best on fingerspelling and common, clearly signed words with good lighting; it will miss or mis-read fast or complex signing. Use `OPENAI_MODEL` to try other models.

## Accounts and deletion

Register / log in with email + password. **Settings → Delete my account** removes the account in one confirmed tap (`DELETE /api/account`); the token stops working immediately and the email can be reused. Camera frames are forwarded to OpenAI for translation and never stored by the server.

## Run it

Server (Node 22.13+):

```bash
cd server
cp .env.example .env      # fill in JWT_SECRET and OPENAI_API_KEY
npm install
npm start                 # loads .env automatically
npm test
```

Mobile:

```bash
cd mobile
cp .env.example .env      # set EXPO_PUBLIC_API_URL to your server (LAN IP in dev)
npm install
npx expo start            # scan with Expo Go, or press i / a for simulators
```

For store builds use EAS (`npx eas build -p ios|android`) and point `EXPO_PUBLIC_API_URL` at an HTTPS deployment of the server.

## Before publishing

- Host the server behind HTTPS; set a strong `JWT_SECRET`.
- Add a privacy policy (frames are sent to OpenAI) and update the bundle ids in `mobile/app.json` (`com.signit.app`).
- Apple requires in-app account deletion for apps with sign-up; this is provided.
