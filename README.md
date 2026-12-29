# Mobile: the guest app with staff mode

The hotel's iOS and Android app. Guests can:
- browse and book rooms, and pay
- see their bills
- reserve the lounge
- order food to their room or their lounge table

When a **staff** account signs in, the app switches to **staff mode**:
- their shift
- the live orders board
- lounge reservations
- front desk
- the room board
- the notification bell

Which of these they see depends on their duties. Like the website, it's white-label: everything except the store listing (name, icon, bundle id) comes from the API at runtime.

| | |
|---|---|
| Framework | Expo SDK 58, React Native 0.88, React 19, strict TypeScript |
| Navigation | Expo Router (file-based, `src/app/`) |
| Data | TanStack React Query 5 |
| Secure storage | `expo-secure-store` (refresh token in the Keychain or Keystore) |
| Dev | Expo Go on a phone, an emulator or simulator, or the web preview at http://localhost:8081 |

> Expo changes between SDK versions. Before using an Expo or React Native API, check the docs for **SDK 58** (https://docs.expo.dev/versions/v58.0.0/) and add packages with `npx expo install` so versions match (see `AGENTS.md`).

## Contents

- [Quick start](#quick-start)
- [Scripts](#scripts)
- [Configuration](#configuration)
- [Screens](#screens)
- [Staff mode](#staff-mode)
- [Folder layout](#folder-layout)
- [How it fits together](#how-it-fits-together)
- [Building for the stores (EAS)](#building-for-the-stores-eas)
- [Making a hotel's own app](#making-a-hotels-own-app)
- [Troubleshooting](#troubleshooting)

## Quick start

```bash
# the API must be running (cd ../backend && npm run dev)
cd mobile
npm install
cp .env.example .env     # set EXPO_PUBLIC_API_URL (see below)
npm start                # scan the QR code with Expo Go, or press a / i / w
```

`EXPO_PUBLIC_API_URL` must be reachable **from the device**:

| Running on | Use |
|---|---|
| Physical phone (Expo Go) | `http://<your-computer-LAN-IP>:4000`. Also set `PUBLIC_URL` in `backend/.env` to the same address so locally uploaded photos load |
| Android emulator | `http://10.0.2.2:4000` |
| iOS simulator, web preview | `http://localhost:4000` |

## Scripts

| Command | What it does |
|---|---|
| `npm start` | Expo dev server (QR code for Expo Go) |
| `npm run android` / `npm run ios` / `npm run web` | Start and open on that platform |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | `expo lint` (ESLint with `eslint-config-expo`, React hooks rules including `react-hooks/purity`) |
| `npx expo-doctor` | Checks dependencies and config |
| `npx expo install --fix` | Moves packages to the versions SDK 58 expects |

Run `npm run lint` and `npm run typecheck` before you finish a change.

## Configuration

**Runtime (`.env`)**
- `EXPO_PUBLIC_API_URL`: the API's address. It's built into the bundle, so restart `npm start` after changing it. For release builds, use the HTTPS address.

**Build time (`app.config.ts`).** These are read from environment variables when building:

| Variable | Default | Used for |
|---|---|---|
| `APP_NAME` | `LuxeStay` (from `app.json`) | Name under the icon and in the stores |
| `APP_ID` | `com.luxestay.app` | iOS bundle identifier and Android package. Must be unique per hotel |
| `APP_SCHEME` | `luxestay` | Deep-link scheme (`luxestay://…`) |
| `APP_SLUG` | `luxestay` | Expo project slug |
| `APP_PRIMARY_COLOR` | `#1B2A4A` | Android adaptive-icon background |

Icons and splash images are in `assets/`. Replace them for each hotel.

## Screens

| Route (`src/app/`) | Screen |
|---|---|
| `(tabs)/index` | **Stay**: location chips, hero, "you're checked in" card, room list |
| `room/[id]` | Room details, dates and guests, live price, book (pay now or at the hotel) |
| `(tabs)/dining` | The branch menu. Checked-in guests order to their room and seated lounge guests to their table. Their live orders, with pay and cancel |
| `cart` (modal) | The order: quantities, notes, **where to bring it** (if both a table and a room are possible), table bill, room charge or pay online |
| `(tabs)/lounge` | **Lounge**: the location's spaces (tables or private hire), hours, party size and cost, and a "you're seated" card that links to the menu. The tab only shows when the location has a lounge |
| `lounge/[id]` | **Reserve**: choose the day, guests and a free time, then add a phone number, occasion and notes. Free tables confirm at once, deposits and fees go to checkout, private hire is sent for approval |
| `(tabs)/bookings` | **My bookings**, with a **Stays / Lounge** switch. Stays show bills, pay, cancel and room service. Lounge reservations show status, table, bill, pay, cancel or withdraw, and "Order to my table" |
| `pay/[reference]` | Payment status; in test mode, simulate success or failure |
| `(tabs)/profile` | Account, hotel contact details, change password, sign out |
| `login` (modal) | Sign in and create an account |
| `change-password` | Forced on first sign-in for accounts created by the hotel |
| `staff` | **Staff mode** (below) |

## Staff mode

`src/app/_layout.tsx` sends signed-in `STAFF` accounts to `/staff`. Anyone who must change their password is sent to `/change-password` first. Staff never see the guest tabs.

| Tab | Duties | What it does |
|---|---|---|
| **Orders** | Room service, kitchen, front desk | Live board, refreshed every 10 s. A new order **vibrates** the phone and shows a banner. Each ticket shows where it goes ("Room 204" or "Table 5 · The Lounge"). Kitchen: *Start preparing*, *Ready for pickup*. Waiters: *I'll take it*, *Picked up*, *Delivered*, *Hand back*. Front desk and kitchen can cancel |
| **Lounge** | Lounge host, front desk, room service | Hosts and the front desk see **Today** and **Seated now**. They can type a table number and *Seat*, mark a *No-show* after the start time, record the bill as *Paid cash / card / transfer*, and *Close bill* once everything is delivered and paid. Waiters see seated parties only |
| **Front desk** | Front desk | Arrivals, in-house, departures; check-in (picks a clean free room) and check-out |
| **Rooms** | Front desk, housekeeping | Room board; *Mark clean* / *Mark dirty* |
| **Me** | Everyone | Today's numbers (time on shift, orders, check-ins, lounge parties seated), **notification settings** (app / email per category), change password, sign out |

**The bell** (top right of the header) shows the same notifications as the web staff dashboard's bell: new orders, bookings, reservations and alerts for the person's duties while they're on shift. It checks every 30 seconds while the app is open and vibrates when the count goes up during a shift. On the Orders tab, which already buzzes for new orders, it vibrates for everything else (new bookings, reservations, alerts) but not again for the orders. Tapping a notification marks it read and opens the matching tab. Code: `src/components/NotificationBell.tsx`. It only works while the app is open; alerts on a locked phone need push notifications (not built).

Every action needs **Start shift**. Approving private hire, walk-ins, phone bookings, adding table orders and other less common tasks are on the web staff dashboard and console.

## Folder layout

```
mobile/
├─ app.json · app.config.ts   app identity (white-label values from env vars)
├─ assets/                    icon, adaptive icon, splash, favicon
└─ src/
   ├─ app/                    routes only (Expo Router)
   │  ├─ _layout.tsx          providers, the stack, role routing (staff → /staff)
   │  ├─ (tabs)/              Stay, Dining, Lounge, Bookings, Account
   │  ├─ room/[id].tsx · lounge/[id].tsx · pay/[reference].tsx
   │  └─ cart.tsx · login.tsx · change-password.tsx · staff.tsx
   ├─ components/             ui.tsx (Button, Stepper, StatusPill, Card, notify, confirmAction,
   │                          startCheckout), LocationChips, ReservationCard,
   │                          NotificationBell (staff bell + notification settings)
   └─ lib/
      ├─ api.ts               fetch wrapper: access token in memory, refresh token in SecureStore,
      │                       refresh on 401, money formatting
      ├─ auth.tsx             session provider
      ├─ settings.tsx         brand + chosen location (saved on the device), brand colours
      ├─ queries.ts           React Query hooks, including lounge and useOrderTargets
      ├─ cart.tsx             food cart (in memory)
      ├─ lounge.ts            lounge helpers (price line, largest party)
      ├─ dates.ts · theme.ts  dates; colours and status labels
      └─ types.ts             API response types
```

Keep non-route code out of `src/app/`. Every file there becomes a screen.

## How it fits together

- **Sign-in.** The API returns the refresh token in the response body for `X-Client-App: mobile`. It's stored in the device's secure storage (in memory on the web preview) and rotated on every refresh.
- **Location.** `settings.tsx` loads `/api/settings`, remembers the chosen branch on the device, and works out readable text colours from the brand colours.
- **Ordering food.** `useOrderTargets()` returns where an order can go right now: the guest's seated lounge table at this location, and/or their room if room service is on. The cart sends `reservationId` or `bookingId` to match. The server prices every line again.
- **Payments.** `startCheckout` opens the provider's https checkout in the browser, then shows `pay/[reference]`. That screen polls until the payment is settled.
- **Alerts and dialogs.** `notify` and `confirmAction` use native alerts, or `window.alert` / `confirm` on the web preview.

## Building for the stores (EAS)

```bash
npx eas-cli@latest login
npx eas-cli@latest build:configure          # first time: creates eas.json
APP_NAME="Seaside Hotel" APP_ID=com.seasidehotel.app APP_SCHEME=seaside \
EXPO_PUBLIC_API_URL=https://api.seasidehotel.com \
  npx eas-cli@latest build --platform all
npx eas-cli@latest submit --platform all    # upload to App Store Connect / Google Play
```

- Builds happen in Expo's cloud. You don't need Xcode or Android Studio.
- `ios/` and `android/` are generated. Never edit them by hand; change `app.json`, `app.config.ts` or config plugins instead.
- For JavaScript-only changes, ship an over-the-air update with `npx eas-cli@latest update` instead of a new store build.
- Adding a library with native code means Expo Go can't run it. You'll need a development build (`npx expo run:android|ios` or `eas build --profile development`).

## Making a hotel's own app

1. Set `APP_NAME`, `APP_ID`, `APP_SCHEME` and `APP_PRIMARY_COLOR`, and replace the images in `assets/`.
2. Point `EXPO_PUBLIC_API_URL` at that hotel's API (HTTPS).
3. Build and submit with EAS (above).

Colours, logo, locations, menu, lounge spaces and policies all come from the console. Changing them there needs no new app build.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| "Network request failed" on a phone | `EXPO_PUBLIC_API_URL` is `localhost`. Use the computer's LAN IP, on the same Wi-Fi |
| Room photos don't load on a phone | `PUBLIC_URL` in `backend/.env` is `localhost` (local uploads only) |
| Signed out after reloading the web preview | Expected: the web preview keeps the refresh token in memory only |
| No Lounge tab | The chosen location has no active lounge spaces |
| Staff buttons greyed out | Not on shift. Tap **Start shift** |
| Version mismatch warnings | Run `npx expo install --fix`, then `npx expo-doctor` |
