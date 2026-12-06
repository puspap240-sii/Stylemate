# System Request

## Project

StyleMate is a new wardrobe planning and social style web application. It uses React and Vite, a Node.js and Express REST API, and MySQL.

## Business need

People need a simple place to organize clothing, make outfit choices from items they already own, and share inspiration with a style community.

## Proposed capabilities

- Register and sign in securely.
- Add, edit, remove, search, and filter personal wardrobe items, including photos.
- Recommend outfit combinations using occasion and style preferences and save favorite combinations.
- Publish style posts and interact through likes, comments, follows, and saved posts.
- Show a dashboard with today's pick, schedule and weather context, recent items, and popular posts.

## Users

Registered members manage a private closet and participate in the feed. Visitors can view public feed content and register to use personal features.

## Constraints

- MySQL must be installed and configured separately.
- Uploaded images are stored on the API server's local disk for this initial release.
- Weather is a design-context field and is not connected to a live weather provider.
- The desktop wireframes define the primary visual and page structure; the interface also adapts to smaller screens.
