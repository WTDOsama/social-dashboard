# Social Dashboard

Followers, likes, comments and engagement across several social accounts, in one place.
React and Recharts on the front, Express and MongoDB behind.

## Run it

You need Node 20.19 or newer.

```sh
npm run setup
npm start          # builds the client, then serves everything on http://localhost:4000
```

No database is needed to try it. If `MONGODB_URI` is empty, the server downloads MongoDB (about 80 MB, once) and stores data in `server/.cache`.
Click **Open the demo account**, or use `demo@example.com` / `demo-dashboard`.

To work on the code, run `npm run dev` in `server/` and in `client/`, then open http://localhost:5173.
Run the tests with `npm test`.

## What is real and what is sample data

| Platform | Data |
| --- | --- |
| Bluesky | Live, from the public API. No key needed. |
| YouTube | Live once you add a free YouTube Data API key. Sample data until then. |
| Instagram, TikTok, X | Generated sample data, labelled as such in the app. |

For YouTube, enable **YouTube Data API v3** in Google Cloud and create an API key. With the server, set `YOUTUBE_API_KEY`. For the browser-only demo, set `VITE_YOUTUBE_API_KEY` and restrict the key to your site, because visitors can see it. Shares, reach and impressions aren't public on YouTube.

To make another platform live, copy the shape of `server/services/providers/bluesky.js` (`normalize` and `fetch`) and register it in `providers/index.js`. `services/http.js` already handles rate limits and retries.

Connecting an account reads public data only. It doesn't prove the user owns that account; that needs each platform's OAuth.

## How the numbers work

- **Engagement rate** is likes + comments + shares per post, divided by followers when it was posted.
- **Likes and comments** are grouped by the day the post was published, not the day the like arrived.
- **Follower history** starts when an account is connected, because the platforms don't provide the past.
- **Reach and impressions** show as unavailable when a platform doesn't publish them, as with Bluesky.
- Days are in UTC. Reports end yesterday, so they only hold complete days.

## Layout

```
client/  components/  pages/  charts/  services/  App.jsx  index.jsx
server/  routes/  controllers/  models/  middleware/  services/  tests/  server.js
```

## API

All routes start with `/api`. Everything except register, login, config and health needs `Authorization: Bearer <token>`.

| Route | Purpose |
| --- | --- |
| `POST /auth/register`, `POST /auth/login` | Returns a token and the user |
| `GET, PUT /auth/me`, `PUT /auth/password` | Profile, dashboard layout, password |
| `GET, POST /accounts`, `POST /accounts/:id/sync`, `DELETE /accounts/:id` | Connected accounts |
| `GET /analytics/overview` | Totals, trends, hashtags and insights. Filters: `platform type level from to` |
| `GET /posts`, `GET /posts/export` | Paged list and CSV. Adds `q hashtag sort dir page limit` |
| `GET, POST /reports`, `GET /reports/:id/pdf` or `/csv`, `DELETE /reports/:id` | Reports |
| `GET /notifications`, `POST /notifications/read` | Notifications |
| `GET, POST /goals`, `DELETE /goals/:id` | Goals |
| `GET /stream` | Live updates (server-sent events) |

## Deploy

### Demo only, no accounts needed

Import the repo in Vercel with `client` as the root directory and leave `VITE_API_URL` empty. The site then offers a demo that runs entirely in the visitor's browser. There is no registration or PDF export, and changes stay in that browser.

### Full app

1. **MongoDB Atlas:** create a cluster and copy its connection string.
2. **Render:** create a Blueprint from this repo (`render.yaml`). Set `MONGODB_URI`, and set `CLIENT_ORIGIN` to your Vercel address.
3. **Vercel:** import the repo with `client` as the root directory. Set `VITE_API_URL` to your Render address.

Set `DEMO_MODE=true` on the server if you want the demo login in production.

Run one server instance. Scheduled syncs, live updates and rate limits are kept in that process; running several needs a shared store such as Redis.

The login token is kept in browser storage so the client and API can live on different sites. If you host both on one domain, an httpOnly cookie is the safer choice.
