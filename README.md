# Folio Community Library

A React reading room for browsing physical books, reserving individual copies, donating books and arranging swaps. Bun serves the frontend and the API. Prisma connects to Neon PostgreSQL.

## Run locally

From this directory, install dependencies with `bun install`. Set `DATABASE_URL` in `.env` to your Neon PostgreSQL connection string. Then run:

```sh
bun run db:migrate
bun run build
PORT=4317 bun start
```

Open http://127.0.0.1:4317. The migration uses the `folio` schema unless your connection string specifies another schema. Startup seeds the catalogue without replacing existing loans or member records. With no connection string, development uses local PostgreSQL in `.data`.

## Library accounts

Create a library card using the profile button. Members can reserve available copies, manage saved books and see their transactions in **My shelf**. Reservations hold an individual copy until issued or cancelled. Issued loans are due in 14 days.

To grant coordinator access to an existing member, run `bun run coordinator member@example.com` and refresh that member's page. The profile menu will show **Librarian’s desk** for donation review, issues, returns and overdue loans. Physical handovers take place at the library desk.

## Verify

`bun test` exercises authentication, permissions, competing copy requests, donation decisions, returns, swap cancellation and completed handovers against isolated PostgreSQL. Cover art sources are listed in `public/covers/credits.txt`.
