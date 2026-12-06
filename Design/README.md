# Design

## Mockup screens

Open [StyleMate Mockup.html](StyleMate%20Mockup.html) in a browser to view the desktop mockup. Use the top navigation to move between its four screens:

- **Home:** a featured outfit, Today's Pick, recent closet items, and style inspiration.
- **My Closet:** a category and season filter rail, search, add-item action, and clothing grid.
- **Outfit Picks:** occasion, weather, and style preferences beside three outfit cards.
- **Style Feed:** feed tabs, sample outfit posts, create-post action, and trending topics.

The HTML file is a visual prototype with sample content. It does not submit posts or save changes to the database.

## Visual system

- Warm cream page background with white surfaces and quiet beige borders.
- Forest green for active states and primary navigation accents.
- Terracotta for primary calls to action; navy and olive are supporting outfit colors.
- Georgia-style display headings and a clean sans-serif body font.
- Rounded cards and pill controls echo the finished wireframes without reducing form contrast.

## Application architecture

The application uses a browser frontend in `Implementation/frontend/`, an Express REST API in `Implementation/backend/`, and MySQL for persistent data. See `Implementation/README.md` for setup and current API details.

## Data model

[StyleMate ER Diagram.mmd](StyleMate%20ER%20Diagram.mmd) documents the entities and foreign-key relationships in `Implementation/backend/database/stylemate.sql`. It covers accounts, catalog products, personal closet items, outfits, favorites, cart lines, and orders. The current schema does not include social-post, like, comment, or follow tables.
